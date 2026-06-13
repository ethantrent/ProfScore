/**
 * ProfScore — Background Service Worker
 * 
 * Responsibilities:
 * 1. Message router for content script ↔ RMP API communication
 * 2. RMP GraphQL client (bypasses CORS by running in service worker context)
 * 3. Cache manager using chrome.storage.local with 24hr TTL
 * 4. School resolver: domain → RMP school name
 * 
 * MV3 Service Worker Lifecycle Notes:
 * - Can be terminated at ANY time by Chrome (idle ~30s)
 * - Don't rely on in-memory state between message calls
 * - All persistent state goes through chrome.storage
 * - Listeners must be registered synchronously at top level
 */

// ─── Constants ──────────────────────────────────────────────────────────────────

const RMP_GRAPHQL_URL = 'https://www.ratemyprofessors.com/graphql';
const RMP_AUTH_HEADER = 'Basic dGVzdDp0ZXN0';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const CACHE_PREFIX = 'rmp_cache_';
const SCHOOL_CACHE_PREFIX = 'rmp_school_';

// ─── GraphQL Queries ────────────────────────────────────────────────────────────

const SEARCH_SCHOOL_QUERY = `
  query SearchSchoolsQuery($query: SchoolSearchQuery!) {
    newSearch {
      schools(query: $query) {
        edges {
          node {
            id
            name
            city
            state
          }
        }
      }
    }
  }
`;

const SEARCH_TEACHERS_QUERY = `
  query NewSearchTeachersQuery($text: String!, $schoolID: ID!) {
    newSearch {
      teachers(query: { text: $text, schoolID: $schoolID }) {
        edges {
          cursor
          node {
            id
            legacyId
            firstName
            lastName
            avgRating
            avgDifficulty
            numRatings
            wouldTakeAgainPercent
            department
            school {
              name
              id
            }
            teacherRatingTags {
              tagName
              tagCount
            }
          }
        }
      }
    }
  }
`;

const GET_TEACHER_QUERY = `
  query TeacherRatingsPageQuery($id: ID!) {
    node(id: $id) {
      ... on Teacher {
        id
        legacyId
        firstName
        lastName
        avgRating
        avgDifficulty
        numRatings
        wouldTakeAgainPercent
        department
        school {
          name
          id
        }
        teacherRatingTags {
          tagName
          tagCount
        }
        ratings(first: 5) {
          edges {
            node {
              comment
              qualityRating
              difficultyRating
              class
              date
              thumbsUpTotal
              thumbsDownTotal
            }
          }
        }
      }
    }
  }
`;

// ─── Rate Limiter ───────────────────────────────────────────────────────────────
// Max concurrent RMP requests to avoid triggering anti-abuse. Queues excess.

const MAX_CONCURRENT = 3;
const REQUEST_TIMEOUT_MS = 8000;
let activeRequests = 0;
const requestQueue = [];

function enqueueRequest(fn) {
  return new Promise((resolve, reject) => {
    const execute = async () => {
      activeRequests++;
      try {
        const result = await fn();
        resolve(result);
      } catch (error) {
        reject(error);
      } finally {
        activeRequests--;
        processQueue();
      }
    };

    if (activeRequests < MAX_CONCURRENT) {
      execute();
    } else {
      requestQueue.push(execute);
    }
  });
}

function processQueue() {
  while (requestQueue.length > 0 && activeRequests < MAX_CONCURRENT) {
    const next = requestQueue.shift();
    next();
  }
}

// ─── RMP GraphQL Client ─────────────────────────────────────────────────────────

async function rmpGraphQL(query, variables) {
  return enqueueRequest(() => rmpGraphQLRaw(query, variables));
}

async function rmpGraphQLRaw(query, variables, retryCount = 1) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(RMP_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': RMP_AUTH_HEADER,
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      // Retry on 5xx server errors
      if (response.status >= 500 && retryCount > 0) {
        await new Promise(r => setTimeout(r, 1000));
        return rmpGraphQLRaw(query, variables, retryCount - 1);
      }
      throw new Error(`RMP API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    if (data.errors) {
      throw new Error(`RMP GraphQL error: ${data.errors[0]?.message || 'Unknown error'}`);
    }

    return data.data;
  } catch (error) {
    clearTimeout(timeout);

    // Retry on network/timeout errors
    if ((error.name === 'AbortError' || error.name === 'TypeError') && retryCount > 0) {
      await new Promise(r => setTimeout(r, 1000));
      return rmpGraphQLRaw(query, variables, retryCount - 1);
    }

    throw error;
  }
}

// ─── School Search ──────────────────────────────────────────────────────────────

async function searchSchool(schoolName) {
  // Check cache first
  const cached = await getCache(SCHOOL_CACHE_PREFIX + normalizeKey(schoolName));
  if (cached) return cached;

  try {
    const data = await rmpGraphQL(SEARCH_SCHOOL_QUERY, { query: { text: schoolName } });
    const schools = data?.newSearch?.schools?.edges?.map(e => e.node) || [];

    // Prefer exact name match
    const exactMatch = schools.find(s => 
      s.name.toLowerCase() === schoolName.toLowerCase()
    );
    const result = exactMatch || (schools.length > 0 ? schools[0] : null);

    if (result) {
      await setCache(SCHOOL_CACHE_PREFIX + normalizeKey(schoolName), result);
    }

    return result;
  } catch (error) {
    console.error('[ProfScore] School search failed:', error);
    return null;
  }
}

// ─── Professor Search ───────────────────────────────────────────────────────────

async function searchProfessor(professorName, schoolName) {
  const cacheKey = CACHE_PREFIX + normalizeKey(`${schoolName}::${professorName}`);

  // Check cache first
  const cached = await getCache(cacheKey);
  if (cached) return cached;

  try {
    // Resolve school to RMP ID
    const school = await searchSchool(schoolName);
    if (!school) {
      const notFound = buildNotFoundResult(professorName);
      // Cache "not found" for 6 hours to avoid re-querying
      await setCache(cacheKey, notFound, 6 * 60 * 60 * 1000);
      return notFound;
    }

    // Search for the professor
    const data = await rmpGraphQL(SEARCH_TEACHERS_QUERY, {
      text: professorName,
      schoolID: school.id,
    });

    const teachers = data?.newSearch?.teachers?.edges?.map(e => e.node) || [];

    // Find best match (fuzzy name matching)
    const match = findBestMatch(teachers, professorName);

    if (!match) {
      const notFound = buildNotFoundResult(professorName);
      await setCache(cacheKey, notFound, 6 * 60 * 60 * 1000);
      return notFound;
    }

    const result = normalizeProfessorData(match);
    await setCache(cacheKey, result);
    return result;
  } catch (error) {
    console.error('[ProfScore] Professor search failed:', error);
    return buildNotFoundResult(professorName, error.message);
  }
}

// ─── Professor Detail ───────────────────────────────────────────────────────────

async function getProfessorDetail(professorId) {
  const cacheKey = CACHE_PREFIX + 'detail_' + professorId;
  const cached = await getCache(cacheKey);
  if (cached) return cached;

  try {
    const data = await rmpGraphQL(GET_TEACHER_QUERY, { id: professorId });
    const teacher = data?.node;
    if (!teacher) return null;

    const result = {
      ...normalizeProfessorData(teacher),
      recentReviews: teacher.ratings?.edges?.map(e => ({
        comment: e.node.comment,
        quality: e.node.qualityRating,
        difficulty: e.node.difficultyRating,
        course: e.node.class,
        date: e.node.date,
        thumbsUp: e.node.thumbsUpTotal,
        thumbsDown: e.node.thumbsDownTotal,
      })) || [],
    };

    await setCache(cacheKey, result);
    return result;
  } catch (error) {
    console.error('[ProfScore] Professor detail failed:', error);
    return null;
  }
}

// ─── Data Normalization ─────────────────────────────────────────────────────────

function normalizeProfessorData(teacher) {
  const tags = (teacher.teacherRatingTags || [])
    .sort((a, b) => b.tagCount - a.tagCount)
    .slice(0, 5)
    .map(t => t.tagName);

  return {
    found: true,
    id: teacher.id,
    legacyId: teacher.legacyId,
    firstName: teacher.firstName,
    lastName: teacher.lastName,
    fullName: `${teacher.firstName} ${teacher.lastName}`,
    rating: teacher.avgRating,
    difficulty: teacher.avgDifficulty,
    wouldTakeAgain: teacher.wouldTakeAgainPercent >= 0
      ? Math.round(teacher.wouldTakeAgainPercent)
      : -1,
    numRatings: teacher.numRatings,
    department: teacher.department || '',
    school: teacher.school?.name || '',
    tags,
    url: `https://www.ratemyprofessors.com/professor/${teacher.legacyId}`,
    linkedInUrl: `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(teacher.firstName + ' ' + teacher.lastName)}`,
  };
}

function buildNotFoundResult(professorName, error) {
  return {
    found: false,
    fullName: professorName,
    rating: 0,
    difficulty: 0,
    wouldTakeAgain: -1,
    numRatings: 0,
    department: '',
    school: '',
    tags: [],
    url: `https://www.ratemyprofessors.com/search/professors?q=${encodeURIComponent(professorName)}`,
    linkedInUrl: `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(professorName)}`,
    error: error || null,
  };
}

// ─── Fuzzy Name Matching ────────────────────────────────────────────────────────

function findBestMatch(teachers, searchName) {
  if (teachers.length === 0) return null;
  if (teachers.length === 1) return teachers[0];

  const normalizedSearch = searchName.toLowerCase().trim();
  const searchParts = normalizedSearch.split(/[\s,]+/).filter(Boolean);

  let bestMatch = null;
  let bestScore = -1;

  for (const teacher of teachers) {
    const first = (teacher.firstName || '').toLowerCase();
    const last = (teacher.lastName || '').toLowerCase();
    let score = 0;

    // Exact full name match
    if (`${first} ${last}` === normalizedSearch || `${last}, ${first}` === normalizedSearch) {
      return teacher; // Perfect match
    }

    // Partial matching
    for (const part of searchParts) {
      if (first === part || last === part) score += 3;
      else if (first.startsWith(part) || last.startsWith(part)) score += 2;
      else if (first.includes(part) || last.includes(part)) score += 1;
    }

    // Prefer professors with more ratings (tie-breaker)
    score += Math.min(teacher.numRatings / 100, 0.5);

    if (score > bestScore) {
      bestScore = score;
      bestMatch = teacher;
    }
  }

  // Only return if we have a reasonable match
  return bestScore >= 2 ? bestMatch : (teachers[0] || null);
}

// ─── Cache Layer (chrome.storage.local) ─────────────────────────────────────────

function normalizeKey(str) {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 100);
}

async function getCache(key) {
  try {
    const result = await chrome.storage.local.get(key);
    if (!result[key]) return null;

    const { data, timestamp, ttl } = result[key];
    const effectiveTtl = ttl || CACHE_TTL_MS;

    if (Date.now() - timestamp > effectiveTtl) {
      // Expired — clean up
      chrome.storage.local.remove(key);
      return null;
    }

    return data;
  } catch (error) {
    console.error('[ProfScore] Cache read error:', error);
    return null;
  }
}

async function setCache(key, data, ttl) {
  try {
    await chrome.storage.local.set({
      [key]: {
        data,
        timestamp: Date.now(),
        ttl: ttl || CACHE_TTL_MS,
      },
    });
  } catch (error) {
    console.error('[ProfScore] Cache write error:', error);
  }
}

async function clearAllCache() {
  try {
    const all = await chrome.storage.local.get(null);
    const keysToRemove = Object.keys(all).filter(k => k.startsWith(CACHE_PREFIX) || k.startsWith(SCHOOL_CACHE_PREFIX));
    if (keysToRemove.length > 0) {
      await chrome.storage.local.remove(keysToRemove);
    }
    return keysToRemove.length;
  } catch (error) {
    console.error('[ProfScore] Cache clear error:', error);
    return 0;
  }
}

async function getCacheStats() {
  try {
    const all = await chrome.storage.local.get(null);
    const cacheKeys = Object.keys(all).filter(k => k.startsWith(CACHE_PREFIX) || k.startsWith(SCHOOL_CACHE_PREFIX));
    const totalBytes = JSON.stringify(all).length;
    return {
      entries: cacheKeys.length,
      totalBytes,
      totalKB: Math.round(totalBytes / 1024),
    };
  } catch (error) {
    return { entries: 0, totalBytes: 0, totalKB: 0 };
  }
}

// ─── University Config Loader ───────────────────────────────────────────────────

let universitiesConfig = null;

async function loadUniversitiesConfig() {
  if (universitiesConfig) return universitiesConfig;

  try {
    const url = chrome.runtime.getURL('src/config/universities.json');
    const response = await fetch(url);
    universitiesConfig = await response.json();
    return universitiesConfig;
  } catch (error) {
    console.error('[ProfScore] Failed to load universities config:', error);
    return { universities: [] };
  }
}

async function findUniversityByDomain(hostname) {
  const config = await loadUniversitiesConfig();

  // Also check user-added custom configs
  const customConfigs = await getCustomUniversityConfigs();

  const allUniversities = [...config.universities, ...customConfigs];

  for (const uni of allUniversities) {
    for (const domain of uni.domains) {
      if (hostname === domain || hostname.endsWith('.' + domain)) {
        return uni;
      }
    }
  }

  return null;
}

async function getCustomUniversityConfigs() {
  try {
    const result = await chrome.storage.local.get('custom_universities');
    return result.custom_universities || [];
  } catch {
    return [];
  }
}

// ─── Message Router ─────────────────────────────────────────────────────────────
// Registered synchronously at top level (MV3 requirement)

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Must return true to indicate async response
  handleMessage(message, sender).then(sendResponse).catch(error => {
    console.error('[ProfScore] Message handler error:', error);
    sendResponse({ error: error.message });
  });
  return true;
});

async function handleMessage(message, sender) {
  switch (message.type) {
    case 'SEARCH_PROFESSOR':
      return await searchProfessor(message.professorName, message.schoolName);

    case 'GET_PROFESSOR_DETAIL':
      return await getProfessorDetail(message.professorId);

    case 'SEARCH_SCHOOL':
      return await searchSchool(message.schoolName);

    case 'FIND_UNIVERSITY':
      return await findUniversityByDomain(message.hostname);

    case 'GET_UNIVERSITY_CONFIG':
      return await loadUniversitiesConfig();

    case 'CLEAR_CACHE':
      const cleared = await clearAllCache();
      return { cleared };

    case 'GET_CACHE_STATS':
      return await getCacheStats();

    case 'GET_SETTINGS':
      return await getSettings();

    case 'SAVE_SETTINGS':
      return await saveSettings(message.settings);

    case 'SAVE_CUSTOM_UNIVERSITY':
      return await saveCustomUniversity(message.university);

    default:
      return { error: `Unknown message type: ${message.type}` };
  }
}

// ─── Settings ───────────────────────────────────────────────────────────────────

const DEFAULT_SETTINGS = {
  enabled: true,
  minRatingToShow: 0,
  badgePosition: 'after', // 'before' or 'after' professor name
  showNotFound: false, // Show badge for professors not found on RMP
  tooltipDelay: 200,
  cacheTtlHours: 24,
  primarySchool: null, // User's pinned school name
};

async function getSettings() {
  try {
    const result = await chrome.storage.local.get('profscore_settings');
    return { ...DEFAULT_SETTINGS, ...(result.profscore_settings || {}) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

async function saveSettings(settings) {
  try {
    const current = await getSettings();
    const merged = { ...current, ...settings };
    await chrome.storage.local.set({ profscore_settings: merged });
    return merged;
  } catch (error) {
    return { error: error.message };
  }
}

async function saveCustomUniversity(university) {
  try {
    const existing = await getCustomUniversityConfigs();
    // Update or add
    const idx = existing.findIndex(u => u.id === university.id);
    if (idx >= 0) {
      existing[idx] = university;
    } else {
      existing.push(university);
    }
    await chrome.storage.local.set({ custom_universities: existing });
    return { success: true };
  } catch (error) {
    return { error: error.message };
  }
}

// ─── Extension Install / Update ─────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('[ProfScore] Extension installed! Welcome.');
  } else if (details.reason === 'update') {
    console.log(`[ProfScore] Updated to v${chrome.runtime.getManifest().version}`);
    // Invalidate university config cache on update
    universitiesConfig = null;
  }
});

console.log('[ProfScore] Service worker loaded.');
