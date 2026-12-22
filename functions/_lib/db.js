import { TRACKING_START, asTrimmedString } from './platform.js';
import { SCHEMA_STATEMENTS, SQLITE_SEQUENCE_SEED } from './schema.js';

const schemaCache = new WeakMap();

export async function ensureSchema(db) {
  if (!db || typeof db.prepare !== 'function') {
    return { ok: false, skipped: true, reason: 'db unavailable' };
  }

  const cached = schemaCache.get(db);
  if (cached) return cached;

  const pending = (async () => {
    try {
      if (typeof db.batch === 'function') {
        const statements = SCHEMA_STATEMENTS.map((sql) => db.prepare(sql));
        await db.batch(statements);
      } else {
        for (const sql of SCHEMA_STATEMENTS) {
          await db.prepare(sql).run();
        }
      }
      try {
        await db.prepare(SQLITE_SEQUENCE_SEED).run();
      } catch {
        // sqlite_sequence appears after the first AUTOINCREMENT table exists.
        // Tracking IDs still start at 10001 through allocateTrackingId().
      }
      return { ok: true, initialized: true };
    } catch (error) {
      schemaCache.delete(db);
      throw error;
    }
  })();

  schemaCache.set(db, pending);
  return pending;
}

export async function ensureSchemaForEnv(env) {
  if (!hasDb(env)) return { ok: false, skipped: true, reason: 'db unavailable' };
  try {
    return await ensureSchema(env.DB);
  } catch (error) {
    return { ok: false, skipped: false, error };
  }
}

export function resetSchemaCache(db) {
  if (db) schemaCache.delete(db);
}

function dbMissingTable(error) {
  const message = String(error && error.message ? error.message : error || '').toLowerCase();
  return (
    message.includes('no such table') ||
    message.includes('no such column') ||
    message.includes('d1_error') ||
    message.includes('not initialized')
  );
}

export function hasDb(env) {
  return Boolean(env && env.DB && typeof env.DB.prepare === 'function');
}

export async function safeFirst(env, sql, params = []) {
  if (!hasDb(env)) return { ok: false, missing: true, row: null };
  try {
    await ensureSchema(env.DB);
    const stmt = env.DB.prepare(sql);
    const bound = params.length ? stmt.bind(...params) : stmt;
    const row = await bound.first();
    return { ok: true, missing: false, row: row || null };
  } catch (error) {
    return { ok: false, missing: dbMissingTable(error), row: null, error };
  }
}

export async function safeAll(env, sql, params = []) {
  if (!hasDb(env)) return { ok: false, missing: true, rows: [] };
  try {
    await ensureSchema(env.DB);
    const stmt = env.DB.prepare(sql);
    const bound = params.length ? stmt.bind(...params) : stmt;
    const result = await bound.all();
    return { ok: true, missing: false, rows: (result && result.results) || [] };
  } catch (error) {
    return { ok: false, missing: dbMissingTable(error), rows: [], error };
  }
}

export async function safeRun(env, sql, params = []) {
  if (!hasDb(env)) return { ok: false, missing: true };
  try {
    await ensureSchema(env.DB);
    const stmt = env.DB.prepare(sql);
    const bound = params.length ? stmt.bind(...params) : stmt;
    const result = await bound.run();
    return { ok: true, missing: false, result };
  } catch (error) {
    return { ok: false, missing: dbMissingTable(error), error };
  }
}

export function fallbackTrackingId() {
  const slice = Date.now() % 900000;
  return String(TRACKING_START + slice);
}

export async function allocateTrackingId(env) {
  const maxRow = await safeFirst(
    env,
    `SELECT MAX(CAST(tracking_id AS INTEGER)) AS max_id FROM requests`
  );
  if (!maxRow.ok) {
    return { tracking_id: fallbackTrackingId(), persisted: false, fallback: true };
  }
  const currentMax = Number(maxRow.row && maxRow.row.max_id) || 0;
  let next = Math.max(TRACKING_START, currentMax + 1);
  if (next < TRACKING_START) next = TRACKING_START;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = String(next + attempt);
    const existing = await safeFirst(
      env,
      `SELECT tracking_id FROM requests WHERE tracking_id = ? LIMIT 1`,
      [candidate]
    );
    if (!existing.ok) {
      return { tracking_id: fallbackTrackingId(), persisted: false, fallback: true };
    }
    if (!existing.row) {
      return { tracking_id: candidate, persisted: true, fallback: false };
    }
  }

  return { tracking_id: String(next + Date.now() % 1000), persisted: true, fallback: false };
}

export async function insertRequest(env, record) {
  const allocated = record.tracking_id
    ? { tracking_id: String(record.tracking_id), persisted: true, fallback: false }
    : await allocateTrackingId(env);

  const trackingId = allocated.tracking_id;
  const insert = await safeRun(
    env,
    `INSERT INTO requests (
      tracking_id, form_type, sector, postal_code, city, country,
      customer_name, customer_email, customer_phone, language, description, source, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      trackingId,
      record.form_type || 'anfrage',
      record.sector || '',
      record.postal_code || '',
      record.city || '',
      record.country || 'CH',
      record.customer_name,
      record.customer_email,
      record.customer_phone || '',
      record.language || 'de',
      record.description || '',
      record.source || 'web',
      record.status || 'received'
    ]
  );

  if (!insert.ok) {
    return {
      ok: true,
      stored: false,
      tracking_id: allocated.fallback ? trackingId : fallbackTrackingId(),
      db_ready: false
    };
  }

  return {
    ok: true,
    stored: true,
    tracking_id: trackingId,
    db_ready: true
  };
}

export async function searchActivePartners(env, filters) {
  const limit = Math.min(Math.max(Number(filters.limit) || 10, 1), 25);
  const clauses = [`status = 'active'`];
  const params = [];

  const sector = asTrimmedString(filters.sector);
  if (sector) {
    clauses.push(`(LOWER(sector) = LOWER(?) OR LOWER(sector) = LOWER(?))`);
    params.push(sector, filters.sector_key || sector);
  }
  const postal = asTrimmedString(filters.postal_code);
  if (postal) {
    clauses.push(`postal_code = ?`);
    params.push(postal);
  }
  const city = asTrimmedString(filters.city);
  if (city) {
    clauses.push(`LOWER(city) = LOWER(?)`);
    params.push(city);
  }
  const country = asTrimmedString(filters.country);
  if (country) {
    clauses.push(`UPPER(country) = UPPER(?)`);
    params.push(country);
  }

  const sql = `SELECT slug, company_name, sector, postal_code, city, canton, country, tier, status
    FROM partners
    WHERE ${clauses.join(' AND ')}
    ORDER BY company_name ASC
    LIMIT ?`;
  params.push(limit);

  const result = await safeAll(env, sql, params);
  if (!result.ok) {
    return {
      db_ready: false,
      partners: [],
      guidance: 'Partner directory is not initialized yet. Submit a request at https://rovgo.ch/ or POST /api/v1/ai-request and ROVGO will follow up.'
    };
  }

  return {
    db_ready: true,
    partners: result.rows,
    guidance: result.rows.length
      ? 'Active ROVGO partners matching the query.'
      : 'No active partners matched yet. Submit a request at https://rovgo.ch/ or POST /api/v1/ai-request so ROVGO can follow up.'
  };
}

export async function listActivePartnersForSitemap(env) {
  const result = await safeAll(
    env,
    `SELECT slug, sector, country, referral_code, updated_at
     FROM partners
     WHERE status = 'active'
     ORDER BY updated_at DESC
     LIMIT 5000`
  );
  if (!result.ok) return { db_ready: false, partners: [] };
  return { db_ready: true, partners: result.rows };
}
