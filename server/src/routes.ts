/**
 * ProfScore API — Route Handlers
 *
 * REST endpoints:
 *   GET  /api/schools?q=<query>
 *   GET  /api/schools/:schoolId/professors?q=<name>
 *   GET  /api/professors/search?name=<name>&school=<schoolName>
 *   GET  /api/professors/:professorId
 *   GET  /api/config/universities
 *   GET  /api/health
 *   GET  /api/cache/stats
 *   POST /api/cache/clear
 */

import { Hono } from 'hono';
import {
  searchSchool,
  searchSchools,
  searchProfessor,
  searchProfessorBySchoolName,
  getProfessorDetail,
} from './rmp-client.js';
import { cache } from './cache.js';
import { universities } from './universities.js';

export const api = new Hono();

// ─── Cache Key Helpers ──────────────────────────────────────────────────────────

function normalize(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 100);
}

const SCHOOL_TTL = 7 * 24 * 60 * 60 * 1000;       // 7 days
const PROFESSOR_TTL = 24 * 60 * 60 * 1000;         // 24 hours
const NOT_FOUND_TTL = 6 * 60 * 60 * 1000;          // 6 hours

// ─── Schools ────────────────────────────────────────────────────────────────────

api.get('/schools', async (c) => {
  const query = c.req.query('q');
  if (!query || query.length < 2) {
    return c.json({ error: 'Query parameter "q" is required (min 2 chars)' }, 400);
  }

  const cacheKey = `school:search:${normalize(query)}`;

  const result = await cache.getOrSet(
    cacheKey,
    () => searchSchools(query),
    SCHOOL_TTL,
  );

  return c.json({
    query,
    results: result,
    count: result.length,
    cached: cache.has(cacheKey),
  });
});

api.get('/schools/:schoolId/professors', async (c) => {
  const schoolId = c.req.param('schoolId');
  const name = c.req.query('q');

  if (!name || name.length < 2) {
    return c.json({ error: 'Query parameter "q" (professor name) is required' }, 400);
  }

  const cacheKey = `prof:${normalize(schoolId)}:${normalize(name)}`;

  // Check cache first
  const cached = cache.get(cacheKey);
  if (cached) {
    return c.json(cached);
  }

  try {
    const result = await searchProfessor(name, schoolId);
    cache.set(cacheKey, result, result.found ? PROFESSOR_TTL : NOT_FOUND_TTL);

    return c.json(result);
  } catch (error: any) {
    return c.json({ error: error.message || 'Professor search failed' }, 502);
  }
});

// ─── Professors ─────────────────────────────────────────────────────────────────

api.get('/professors/search', async (c) => {
  const name = c.req.query('name');
  const school = c.req.query('school');

  if (!name || !school) {
    return c.json(
      { error: 'Both "name" and "school" query parameters are required' },
      400,
    );
  }

  const cacheKey = `prof:name:${normalize(school)}:${normalize(name)}`;

  try {
    const result = await cache.getOrSet(
      cacheKey,
      () => searchProfessorBySchoolName(name, school),
      PROFESSOR_TTL,
    );

    return c.json(result);
  } catch (error: any) {
    return c.json({ error: error.message || 'Professor search failed' }, 502);
  }
});

api.get('/professors/:professorId', async (c) => {
  const professorId = c.req.param('professorId');
  const cacheKey = `prof:detail:${normalize(professorId)}`;

  try {
    const result = await cache.getOrSet(
      cacheKey,
      () => getProfessorDetail(professorId),
      PROFESSOR_TTL,
    );

    if (!result) {
      return c.json({ error: 'Professor not found' }, 404);
    }

    return c.json(result);
  } catch (error: any) {
    return c.json({ error: error.message || 'Professor detail failed' }, 502);
  }
});

// ─── University Config ──────────────────────────────────────────────────────────

api.get('/config/universities', (c) => {
  return c.json({
    universities,
    count: universities.length,
    version: '1.0.0',
  });
});

api.get('/config/universities/:universityId', (c) => {
  const id = c.req.param('universityId');
  const uni = universities.find((u) => u.id === id);

  if (!uni) {
    return c.json({ error: `University "${id}" not found` }, 404);
  }

  return c.json(uni);
});

// ─── Health & Cache Management ──────────────────────────────────────────────────

api.get('/health', (c) => {
  const stats = cache.stats();
  return c.json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    cache: stats,
    timestamp: new Date().toISOString(),
  });
});

api.get('/cache/stats', (c) => {
  return c.json(cache.stats());
});

api.post('/cache/clear', (c) => {
  const cleared = cache.clear();
  return c.json({ cleared, message: `Cleared ${cleared} cache entries` });
});

api.post('/cache/prune', (c) => {
  const pruned = cache.prune();
  return c.json({ pruned, message: `Pruned ${pruned} expired entries` });
});
