/**
 * ProfScore API — Server Entry Point
 *
 * Hono + Node.js server with:
 * - CORS for extension and web app
 * - Rate limiting (60 req/min per IP)
 * - Request logging
 * - REST API routes
 * - Periodic cache pruning
 *
 * Run: npm run dev   (tsx watch, hot reload)
 * Run: npm start     (compiled JS, production)
 */

import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { api } from './routes.js';
import { rateLimiter } from './middleware/rate-limit.js';
import { logger } from './middleware/logger.js';
import { cache } from './cache.js';

const app = new Hono();

// ─── Middleware ──────────────────────────────────────────────────────────────────

// CORS — allow requests from extension and localhost dev server
app.use(
  '*',
  cors({
    origin: [
      'chrome-extension://*',
      'http://localhost:3000',
      'http://localhost:5173',
      'http://localhost:4321',
    ],
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  }),
);

// Request logging
app.use('*', logger);

// Rate limiting — 60 requests per minute per IP
app.use(
  '/api/*',
  rateLimiter({
    windowMs: 60_000,
    maxRequests: 60,
  }),
);

// ─── Routes ─────────────────────────────────────────────────────────────────────

// API routes
app.route('/api', api);

// Root — API info
app.get('/', (c) => {
  return c.json({
    name: 'ProfScore API',
    version: '1.0.0',
    description: 'RateMyProfessors data proxy with caching',
    docs: {
      schools: 'GET /api/schools?q=<query>',
      professorsBySchool: 'GET /api/schools/:schoolId/professors?q=<name>',
      professorSearch: 'GET /api/professors/search?name=<name>&school=<schoolName>',
      professorDetail: 'GET /api/professors/:professorId',
      universities: 'GET /api/config/universities',
      health: 'GET /api/health',
      cacheStats: 'GET /api/cache/stats',
    },
  });
});

// 404 fallback
app.notFound((c) => {
  return c.json({ error: 'Not found', path: c.req.path }, 404);
});

// Global error handler
app.onError((error, c) => {
  console.error('🔴 Unhandled error:', error);
  return c.json(
    { error: 'Internal server error', message: error.message },
    500,
  );
});

// ─── Periodic Cache Pruning ─────────────────────────────────────────────────────

// Prune expired entries every 30 minutes
setInterval(() => {
  const pruned = cache.prune();
  if (pruned > 0) {
    console.log(`🧹 Cache pruned: ${pruned} expired entries removed`);
  }
}, 30 * 60 * 1000);

// ─── Start Server ───────────────────────────────────────────────────────────────

const PORT = parseInt(process.env.PORT || '3001', 10);

serve(
  { fetch: app.fetch, port: PORT },
  (info) => {
    console.log('');
    console.log('  ⭐ ProfScore API');
    console.log(`  🚀 Running on http://localhost:${info.port}`);
    console.log(`  📊 Health:     http://localhost:${info.port}/api/health`);
    console.log(`  📚 Schools:    http://localhost:${info.port}/api/schools?q=BYU`);
    console.log(`  🔍 Professors: http://localhost:${info.port}/api/professors/search?name=John+Smith&school=Brigham+Young+University+-+Idaho`);
    console.log('');
  },
);
