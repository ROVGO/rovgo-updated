import { ensureSchemaForEnv, hasDb, safeFirst, safeRun } from './db.js';
import { notifyIndexNow } from './indexnow.js';
import { featuredLocalUrls } from './local-pages.js';

const META_KEY = 'indexnow_local_urls';

function isProductionHost(request) {
  if (!request || !request.url) return false;
  try {
    const host = new URL(request.url).hostname.toLowerCase();
    return host === 'rovgo.ch' || host === 'www.rovgo.ch';
  } catch {
    return false;
  }
}

export async function maybeNotifyLocalIndexNow(env, request) {
  if (!isProductionHost(request)) {
    return { ok: true, skipped: true, reason: 'non_production_host' };
  }
  if (!hasDb(env)) return { ok: false, skipped: true, reason: 'db unavailable' };
  await ensureSchemaForEnv(env);
  const existing = await safeFirst(
    env,
    `SELECT value FROM schema_meta WHERE key = ? LIMIT 1`,
    [META_KEY]
  );
  if (existing.ok && existing.row && String(existing.row.value) === '1') {
    return { ok: true, skipped: true, reason: 'already_notified' };
  }

  const result = await notifyIndexNow(featuredLocalUrls(), env, 10000);
  if (result.ok) {
    await safeRun(
      env,
      `INSERT OR REPLACE INTO schema_meta (key, value, updated_at) VALUES (?, '1', CURRENT_TIMESTAMP)`,
      [META_KEY]
    );
  }
  return result;
}
