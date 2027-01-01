import { sha256Hex } from './crypto.js';
import { ensureSchemaForEnv, hasDb } from './db.js';

export async function consumeLiveSearchLimit(env, request) {
  const ip = request?.headers?.get('CF-Connecting-IP')?.trim() || '';
  if (!ip || ip.length > 64 || !/^[0-9a-f:.]+$/i.test(ip) || !hasDb(env)) {
    return { allowed: false, status: 503, error: 'Live search rate limiting is unavailable' };
  }

  try {
    const schema = await ensureSchemaForEnv(env);
    if (!schema.ok) throw new Error('D1 schema unavailable');
    const hash = await sha256Hex(`live-search:${ip.toLowerCase()}`);
    await env.DB.prepare(
      `DELETE FROM live_search_rate_events
       WHERE occurred_at <= CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) - 60000`
    ).run();
    const accepted = await env.DB.prepare(
      `INSERT INTO live_search_rate_events (ip_hash, occurred_at)
       SELECT ?, CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
       WHERE (SELECT COUNT(*) FROM live_search_rate_events
              WHERE ip_hash = ?
                AND occurred_at > CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) - 60000) < 10
       RETURNING occurred_at`
    ).bind(hash, hash).first();
    if (!accepted) return { allowed: false, status: 429, error: 'Too many requests', retry_after: 60 };
    return { allowed: true };
  } catch (error) {
    console.error('Live search rate limit failed', error && error.name);
    return { allowed: false, status: 503, error: 'Live search rate limiting is unavailable' };
  }
}
