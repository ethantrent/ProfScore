/**
 * ProfScore API — Request Logger Middleware
 *
 * Logs method, path, status, and duration for every request.
 */

import type { Context, Next } from 'hono';

export async function logger(c: Context, next: Next) {
  const start = Date.now();
  const method = c.req.method;
  const path = c.req.path;
  const query = c.req.url.split('?')[1] || '';

  await next();

  const duration = Date.now() - start;
  const status = c.res.status;
  const statusColor = status >= 400 ? '🔴' : status >= 300 ? '🟡' : '🟢';

  console.log(
    `${statusColor} ${method} ${path}${query ? '?' + query : ''} → ${status} (${duration}ms)`,
  );
}
