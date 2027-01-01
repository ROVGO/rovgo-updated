import { ensureSchemaForEnv, safeFirst, safeRun } from './db.js';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 5;
const memoryStore = globalThis.__rovgoRateLimitStore || (globalThis.__rovgoRateLimitStore = new Map());

function clientIp(request) {
  const cf = request.headers.get('CF-Connecting-IP');
  if (cf && cf.trim()) return cf.trim().slice(0, 64);
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim().slice(0, 64);
  return 'unknown';
}

function memoryHit(key, now) {
  const current = memoryStore.get(key);
  if (!current || now - current.window_start >= WINDOW_MS) {
    memoryStore.set(key, { count: 1, window_start: now });
    return { allowed: true, remaining: MAX_REQUESTS - 1, retry_after: 0 };
  }
  current.count += 1;
  memoryStore.set(key, current);
  if (current.count > MAX_REQUESTS) {
    const retry = Math.max(1, Math.ceil((WINDOW_MS - (now - current.window_start)) / 1000));
    return { allowed: false, remaining: 0, retry_after: retry };
  }
  return { allowed: true, remaining: Math.max(0, MAX_REQUESTS - current.count), retry_after: 0 };
}

async function d1Hit(env, key, now) {
  const existing = await safeFirst(
    env,
    'SELECT count, window_start FROM rate_limits WHERE key = ? LIMIT 1',
    [key]
  );
  if (!existing.ok) return null;

  if (!existing.row || now - Number(existing.row.window_start) >= WINDOW_MS) {
    const write = await safeRun(
      env,
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`,
      [key, now]
    );
    if (!write.ok) return null;
    return { allowed: true, remaining: MAX_REQUESTS - 1, retry_after: 0 };
  }

  const nextCount = Number(existing.row.count) + 1;
  const write = await safeRun(
    env,
    'UPDATE rate_limits SET count = ? WHERE key = ?',
    [nextCount, key]
  );
  if (!write.ok) return null;

  if (nextCount > MAX_REQUESTS) {
    const retry = Math.max(1, Math.ceil((WINDOW_MS - (now - Number(existing.row.window_start))) / 1000));
    return { allowed: false, remaining: 0, retry_after: retry };
  }
  return { allowed: true, remaining: Math.max(0, MAX_REQUESTS - nextCount), retry_after: 0 };
}

export function isRateLimitedPath(pathname, method) {
  if (String(method || '').toUpperCase() !== 'POST') return false;
  const path = String(pathname || '').replace(/\/+$/, '') || '/';
  return path === '/api/send-email'
    || path === '/api/v1/ai-request'
    || path === '/mcp'
    || path === '/api/v1/match'
    || path === '/api/v1/providers/register'
    || path === '/api/v1/quick-request'
    || path === '/api/v1/requests'
    || path === '/api/v1/treuhaender/register'
    || path === '/api/v1/partner/auth/request-link'
    || path === '/api/v1/partner/auth/verify'
    || path === '/api/v1/reviews'
    || path === '/api/v1/track';
}

export async function enforceRateLimit(context) {
  const request = context.request;
  const url = new URL(request.url);
  if (!isRateLimitedPath(url.pathname, request.method)) return null;

  const ip = clientIp(request);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const key = `${path}:${ip}`;
  const now = Date.now();

  let result = null;
  try {
    await ensureSchemaForEnv(context.env);
    result = await d1Hit(context.env, key, now);
  } catch {
    result = null;
  }
  if (!result) result = memoryHit(key, now);

  if (result.allowed) return null;

  return new Response(JSON.stringify({
    ok: false,
    error: 'Too Many Requests',
    retry_after: result.retry_after
  }), {
    status: 429,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Retry-After': String(result.retry_after),
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store'
    }
  });
}

export { WINDOW_MS, MAX_REQUESTS };
