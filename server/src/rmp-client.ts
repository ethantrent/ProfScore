/**
 * ProfScore API — RMP GraphQL Client
 *
 * Wraps RateMyProfessors' internal GraphQL API with:
 * - School search + ID resolution
 * - Professor search with fuzzy name matching
 * - Professor detail with recent reviews
 * - Shared type definitions
 */

// ─── Types ──────────────────────────────────────────────────────────────────────

export interface School {
  id: string;
  name: string;
  city: string;
  state: string;
}

export interface Professor {
  found: boolean;
  id: string;
  legacyId: number;
  firstName: string;
  lastName: string;
  fullName: string;
  rating: number;
  difficulty: number;
  wouldTakeAgain: number;
  numRatings: number;
  department: string;
  school: string;
  tags: string[];
  url: string;
  linkedInUrl: string;
  error?: string;
}

export interface ProfessorDetail extends Professor {
  recentReviews: Review[];
}

export interface Review {
  comment: string;
  quality: number;
  difficulty: number;
  course: string;
  date: string;
  thumbsUp: number;
  thumbsDown: number;
}

// ─── Constants ──────────────────────────────────────────────────────────────────

const RMP_GRAPHQL_URL = 'https://www.ratemyprofessors.com/graphql';
const RMP_AUTH_HEADER = 'Basic dGVzdDp0ZXN0';
const REQUEST_TIMEOUT_MS = 10_000;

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
        ratings(first: 10) {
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

// ─── GraphQL Client ─────────────────────────────────────────────────────────────

async function rmpGraphQL(query: string, variables: Record<string, unknown>): Promise<any> {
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
      throw new Error(`RMP API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    if (data.errors) {
      throw new Error(`RMP GraphQL error: ${data.errors[0]?.message || 'Unknown'}`);
    }

    return data.data;
  } catch (error) {
    clearTimeout(timeout);
    throw error;
  }
}

// ─── School Search ──────────────────────────────────────────────────────────────

export async function searchSchool(schoolName: string): Promise<School | null> {
  const data = await rmpGraphQL(SEARCH_SCHOOL_QUERY, { query: { text: schoolName } });
  const schools = data?.newSearch?.schools?.edges?.map((e: any) => e.node) || [];
  
  // Find best match — prefer exact name match
  const exactMatch = schools.find((s: School) => 
    s.name.toLowerCase() === schoolName.toLowerCase()
  );
  return exactMatch || (schools.length > 0 ? schools[0] : null);
}

export async function searchSchools(schoolName: string): Promise<School[]> {
  const data = await rmpGraphQL(SEARCH_SCHOOL_QUERY, { query: { text: schoolName } });
  return data?.newSearch?.schools?.edges?.map((e: any) => e.node) || [];
}

// ─── Professor Search ───────────────────────────────────────────────────────────

export async function searchProfessor(
  professorName: string,
  schoolId: string,
): Promise<Professor> {
  const data = await rmpGraphQL(SEARCH_TEACHERS_QUERY, {
    text: professorName,
    schoolID: schoolId,
  });

  const teachers = data?.newSearch?.teachers?.edges?.map((e: any) => e.node) || [];
  const match = findBestMatch(teachers, professorName);

  if (!match) {
    return buildNotFound(professorName);
  }

  return normalizeProfessor(match);
}

export async function searchProfessorBySchoolName(
  professorName: string,
  schoolName: string,
): Promise<Professor> {
  const school = await searchSchool(schoolName);

  if (!school) {
    return {
      ...buildNotFound(professorName),
      error: `School "${schoolName}" not found on RateMyProfessors`,
    };
  }

  return searchProfessor(professorName, school.id);
}

// ─── Professor Detail ───────────────────────────────────────────────────────────

export async function getProfessorDetail(
  professorId: string,
): Promise<ProfessorDetail | null> {
  const data = await rmpGraphQL(GET_TEACHER_QUERY, { id: professorId });
  const teacher = data?.node;

  if (!teacher) return null;

  return {
    ...normalizeProfessor(teacher),
    recentReviews:
      teacher.ratings?.edges?.map((e: any) => ({
        comment: e.node.comment,
        quality: e.node.qualityRating,
        difficulty: e.node.difficultyRating,
        course: e.node.class,
        date: e.node.date,
        thumbsUp: e.node.thumbsUpTotal,
        thumbsDown: e.node.thumbsDownTotal,
      })) || [],
  };
}

// ─── Normalization ──────────────────────────────────────────────────────────────

function normalizeProfessor(teacher: any): Professor {
  const tags = (teacher.teacherRatingTags || [])
    .sort((a: any, b: any) => b.tagCount - a.tagCount)
    .slice(0, 5)
    .map((t: any) => t.tagName);

  return {
    found: true,
    id: teacher.id,
    legacyId: teacher.legacyId,
    firstName: teacher.firstName,
    lastName: teacher.lastName,
    fullName: `${teacher.firstName} ${teacher.lastName}`,
    rating: teacher.avgRating,
    difficulty: teacher.avgDifficulty,
    wouldTakeAgain:
      teacher.wouldTakeAgainPercent >= 0
        ? Math.round(teacher.wouldTakeAgainPercent)
        : -1,
    numRatings: teacher.numRatings,
    department: teacher.department || '',
    school: teacher.school?.name || '',
    tags,
    url: `https://www.ratemyprofessors.com/professor/${teacher.legacyId}`,
    linkedInUrl: `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(
      teacher.firstName + ' ' + teacher.lastName,
    )}`,
  };
}

function buildNotFound(professorName: string): Professor {
  return {
    found: false,
    id: '',
    legacyId: 0,
    firstName: '',
    lastName: '',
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
  };
}

// ─── Fuzzy Name Matching ────────────────────────────────────────────────────────

function findBestMatch(teachers: any[], searchName: string): any | null {
  if (teachers.length === 0) return null;
  if (teachers.length === 1) return teachers[0];

  const normalized = searchName.toLowerCase().trim();
  const parts = normalized.split(/[\s,]+/).filter(Boolean);

  let bestMatch = null;
  let bestScore = -1;

  for (const teacher of teachers) {
    const first = (teacher.firstName || '').toLowerCase();
    const last = (teacher.lastName || '').toLowerCase();
    let score = 0;

    // Exact match
    if (
      `${first} ${last}` === normalized ||
      `${last}, ${first}` === normalized
    ) {
      return teacher;
    }

    for (const part of parts) {
      if (first === part || last === part) score += 3;
      else if (first.startsWith(part) || last.startsWith(part)) score += 2;
      else if (first.includes(part) || last.includes(part)) score += 1;
    }

    score += Math.min(teacher.numRatings / 100, 0.5);

    if (score > bestScore) {
      bestScore = score;
      bestMatch = teacher;
    }
  }

  return bestScore >= 2 ? bestMatch : teachers[0] || null;
}
