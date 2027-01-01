import { TRACKING_START, asTrimmedString } from './platform.js';
import {
  ALTER_STATEMENTS,
  BACKFILL_STATEMENTS,
  CREATE_TABLE_STATEMENTS,
  INDEX_STATEMENTS,
  REQUIRED_TABLES,
  SCHEMA_VERSION,
  SQLITE_SEQUENCE_SEED
} from './schema.js';

const schemaCache = new WeakMap();
const SCHEMA_VERSION_SELECT = `SELECT value FROM schema_meta WHERE key = 'schema_version' LIMIT 1`;
const SCHEMA_VERSION_UPSERT = `INSERT OR REPLACE INTO schema_meta (key, value, updated_at) VALUES ('schema_version', ?, CURRENT_TIMESTAMP)`;

async function runStatement(db, sql) {
  await db.prepare(sql).run();
}

async function readSchemaVersion(db) {
  try {
    return await db.prepare(SCHEMA_VERSION_SELECT).first();
  } catch {
    return null;
  }
}

function parseAddColumn(sql) {
  const match = String(sql).match(/ALTER TABLE\s+(\w+)\s+ADD COLUMN\s+(\w+)/i);
  if (!match) return null;
  return { table: match[1], column: match[2] };
}

async function existingColumns(db, table) {
  try {
    const result = await db.prepare(`PRAGMA table_info(${table})`).all();
    const rows = (result && result.results) || [];
    return new Set(rows.map((row) => String(row.name)));
  } catch {
    return null;
  }
}

async function addMissingColumns(db) {
  const columnsByTable = new Map();
  for (const sql of ALTER_STATEMENTS) {
    const parsed = parseAddColumn(sql);
    if (!parsed) {
      try {
        await runStatement(db, sql);
      } catch {
        // Duplicate column, missing optional table, or already-applied migration.
      }
      continue;
    }

    if (!columnsByTable.has(parsed.table)) {
      columnsByTable.set(parsed.table, await existingColumns(db, parsed.table));
    }
    const columns = columnsByTable.get(parsed.table);
    if (columns && columns.has(parsed.column)) continue;

    try {
      await runStatement(db, sql);
      if (columns) columns.add(parsed.column);
    } catch {
      // Duplicate column, missing optional table, or already-applied migration.
    }
  }
}

async function requiredTablesExist(db) {
  for (const name of REQUIRED_TABLES) {
    try {
      const row = await db.prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1`
      ).bind(name).first();
      if (!row) return false;
    } catch {
      return false;
    }
  }
  return true;
}

async function writeSchemaVersion(db) {
  await db.prepare(SCHEMA_VERSION_UPSERT).bind(SCHEMA_VERSION).run();
}

async function runEachIgnoringErrors(db, statements) {
  for (const sql of statements) {
    try {
      await runStatement(db, sql);
    } catch {
      // Duplicate column, missing optional table, or already-applied migration.
    }
  }
}

async function createTables(db) {
  if (typeof db.batch === 'function') {
    try {
      const statements = CREATE_TABLE_STATEMENTS.map((sql) => db.prepare(sql));
      await db.batch(statements);
      return;
    } catch {
      // Fall through to per-statement creates so one existing object cannot abort the rest.
    }
  }
  for (const sql of CREATE_TABLE_STATEMENTS) {
    try {
      await runStatement(db, sql);
    } catch {
      // Table already exists with a live definition that CREATE IF NOT EXISTS skipped.
    }
  }
}

function slugify(value) {
  const slug = asTrimmedString(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'partner';
}

export function normalizeDirectoryRow(row, sourceTable) {
  if (!row) return null;
  const sector = asTrimmedString(row.sector) || asTrimmedString(row.category);
  const status = asTrimmedString(row.status) || 'active';
  return {
    ...row,
    source_table: sourceTable,
    sector,
    category: asTrimmedString(row.category) || sector,
    status,
    slug: asTrimmedString(row.slug) || slugify(row.company_name || row.email || `partner-${row.id}`),
    postal_code: asTrimmedString(row.postal_code),
    city: asTrimmedString(row.city),
    canton: asTrimmedString(row.canton),
    country: asTrimmedString(row.country) || 'CH',
    tier: asTrimmedString(row.tier) || asTrimmedString(row.subscription_status) || 'free',
    source_platform: asTrimmedString(row.source_platform) || 'rovgo'
  };
}

async function uniquePartnerSlug(db, base, excludeId) {
  let slug = slugify(base);
  for (let i = 0; i < 8; i += 1) {
    const candidate = i === 0 ? slug : `${slug}-${i + 1}`;
    const existing = await db.prepare(`SELECT id FROM partners WHERE slug = ? LIMIT 1`).bind(candidate).first();
    if (!existing || (excludeId && Number(existing.id) === Number(excludeId))) return candidate;
  }
  return `${slug}-${Date.now() % 10000}`;
}

async function syncProvidersIntoPartners(db) {
  try {
    const listed = await db.prepare(`SELECT * FROM providers`).all();
    const rows = (listed && listed.results) || [];
    for (const raw of rows) {
      const provider = normalizeDirectoryRow(raw, 'providers');
      const email = asTrimmedString(provider.email).toLowerCase();
      if (!email) continue;
      const existing = await db.prepare(
        `SELECT id, slug FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`
      ).bind(email).first();
      const sector = provider.sector || provider.category || 'general';
      const city = provider.city || 'Switzerland';
      if (existing) {
        try {
          await db.prepare(
            `UPDATE partners
             SET company_name = COALESCE(NULLIF(?, ''), company_name),
                 phone = COALESCE(NULLIF(?, ''), phone),
                 sector = COALESCE(NULLIF(?, ''), sector),
                 city = COALESCE(NULLIF(?, ''), city),
                 country = COALESCE(NULLIF(?, ''), country),
                 postal_code = COALESCE(NULLIF(?, ''), postal_code),
                 status = CASE WHEN status = 'pending' THEN 'active' ELSE status END,
                 source_platform = COALESCE(NULLIF(source_platform, ''), 'rovgo'),
                 updated_at = datetime('now')
             WHERE id = ?`
          ).bind(
            provider.company_name || '',
            provider.phone || '',
            sector,
            city,
            provider.country || 'CH',
            provider.postal_code || '',
            existing.id
          ).run();
        } catch {
          // Keep the existing partner row if a live column is still missing.
        }
        continue;
      }

      const slug = await uniquePartnerSlug(db, provider.slug || provider.company_name || email);
      try {
        await db.prepare(
          `INSERT INTO partners (
            slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
            tier, status, referral_code, referred_by, stripe_customer_id, source_platform, subscription_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`
        ).bind(
          slug,
          provider.company_name || email,
          provider.contact_name || provider.company_name || '',
          email,
          provider.phone || '',
          sector,
          provider.postal_code || '',
          city,
          provider.canton || '',
          provider.country || 'CH',
          provider.tier || 'free',
          provider.referral_code || null,
          provider.referred_by || null,
          provider.stripe_customer_id || '',
          provider.source_platform || 'rovgo',
          provider.subscription_status || provider.tier || 'free'
        ).run();
      } catch {
        // A unique slug/email race must never abort schema readiness.
      }

      if (!asTrimmedString(raw.slug)) {
        try {
          await db.prepare(`UPDATE providers SET slug = ?, updated_at = datetime('now') WHERE id = ?`)
            .bind(slug, provider.id)
            .run();
        } catch {
          // slug column may be unavailable on a partially migrated table.
        }
      }
    }
  } catch {
    // providers may be empty or still using the original live definition.
  }
}

export async function ensureSchema(db) {
  if (!db || typeof db.prepare !== 'function') {
    return { ok: false, skipped: true, reason: 'db unavailable' };
  }

  const cached = schemaCache.get(db);
  if (cached) return cached;

  const pending = (async () => {
    try {
      const row = await readSchemaVersion(db);
      if (row && String(row.value) === SCHEMA_VERSION) {
        return { ok: true, cached: false, fast_path: true };
      }

      await createTables(db);
      await addMissingColumns(db);
      await runEachIgnoringErrors(db, BACKFILL_STATEMENTS);
      await runEachIgnoringErrors(db, INDEX_STATEMENTS);
      try {
        await db.prepare(SQLITE_SEQUENCE_SEED).run();
      } catch {
        // sqlite_sequence appears after the first AUTOINCREMENT table exists.
        // Tracking IDs still start at 10001 through allocateTrackingId().
      }
      await syncProvidersIntoPartners(db);
      if (await requiredTablesExist(db)) {
        await writeSchemaVersion(db);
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

export async function loadRequestRepeatFields(env, trackingId) {
  const id = asTrimmedString(trackingId);
  const fallback = { sector: '', city: '', lang: 'de' };
  if (!id) return fallback;
  const found = await safeFirst(
    env,
    `SELECT sector, category, city, lang, language FROM requests WHERE tracking_id = ? LIMIT 1`,
    [id]
  );
  if (!found.ok || !found.row) return fallback;
  return {
    sector: asTrimmedString(found.row.sector || found.row.category),
    city: asTrimmedString(found.row.city),
    lang: asTrimmedString(found.row.lang || found.row.language) || 'de'
  };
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

function requestInsertFields(record, trackingId) {
  const sector = asTrimmedString(record.sector || record.category) || 'general';
  const category = asTrimmedString(record.category || record.sector) || sector || 'general';
  const postal = asTrimmedString(record.postal_code);
  const city = asTrimmedString(record.city) || postal || 'Switzerland';
  const language = asTrimmedString(record.language || record.lang) || 'de';
  return {
    trackingId,
    form_type: record.form_type || 'anfrage',
    sector,
    category,
    postal_code: postal,
    city,
    country: record.country || 'CH',
    customer_name: record.customer_name,
    customer_email: record.customer_email,
    customer_phone: record.customer_phone || '',
    language,
    lang: record.lang || language,
    description: record.description || '',
    source: record.source || 'web',
    source_platform: record.source_platform || 'rovgo',
    ecosystem_user_id: record.ecosystem_user_id || '',
    canton: asTrimmedString(record.canton),
    status: record.status || 'received',
    recurrence: record.recurrence || 'once',
    matching_mode: record.matching_mode || '',
    profession: record.profession || '',
    remote_service: Number(record.remote_service) === 1 ? 1 : 0
  };
}

export async function insertRequest(env, record) {
  const allocated = record.tracking_id
    ? { tracking_id: String(record.tracking_id), persisted: true, fallback: false }
    : await allocateTrackingId(env);

  const trackingId = allocated.tracking_id;
  const fields = requestInsertFields(record, trackingId);

  const recurrenceInsert = await safeRun(
    env,
    `INSERT INTO requests (
      tracking_id, form_type, sector, category, postal_code, city, country,
      customer_name, customer_email, customer_phone, language, lang, description,
      source, source_platform, ecosystem_user_id, canton, status, recurrence
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      fields.trackingId,
      fields.form_type,
      fields.sector,
      fields.category,
      fields.postal_code,
      fields.city,
      fields.country,
      fields.customer_name,
      fields.customer_email,
      fields.customer_phone,
      fields.language,
      fields.lang,
      fields.description,
      fields.source,
      fields.source_platform,
      fields.ecosystem_user_id,
      fields.canton,
      fields.status,
      fields.recurrence
    ]
  );

  if (recurrenceInsert.ok) {
    try {
      await safeRun(
        env,
        `UPDATE requests SET matching_mode = ?, profession = ?, remote_service = ? WHERE tracking_id = ?`,
        [fields.matching_mode || null, fields.profession || null, fields.remote_service, trackingId]
      );
    } catch {
      // Older live schemas receive these columns through ensureSchema.
    }
    return {
      ok: true,
      stored: true,
      tracking_id: trackingId,
      db_ready: true
    };
  }

  const fullInsert = await safeRun(
    env,
    `INSERT INTO requests (
      tracking_id, form_type, sector, category, postal_code, city, country,
      customer_name, customer_email, customer_phone, language, lang, description,
      source, source_platform, ecosystem_user_id, canton, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      fields.trackingId,
      fields.form_type,
      fields.sector,
      fields.category,
      fields.postal_code,
      fields.city,
      fields.country,
      fields.customer_name,
      fields.customer_email,
      fields.customer_phone,
      fields.language,
      fields.lang,
      fields.description,
      fields.source,
      fields.source_platform,
      fields.ecosystem_user_id,
      fields.canton,
      fields.status
    ]
  );

  if (fullInsert.ok) {
    try {
      await safeRun(
        env,
        `UPDATE requests SET recurrence = ? WHERE tracking_id = ?`,
        [fields.recurrence, trackingId]
      );
      await safeRun(
        env,
        `UPDATE requests SET matching_mode = ?, profession = ?, remote_service = ? WHERE tracking_id = ?`,
        [fields.matching_mode || null, fields.profession || null, fields.remote_service, trackingId]
      );
    } catch {
      // Older live schemas may not have recurrence yet.
    }
    return {
      ok: true,
      stored: true,
      tracking_id: trackingId,
      db_ready: true
    };
  }

  const liveInsert = await safeRun(
    env,
    `INSERT INTO requests (
      customer_name, customer_email, customer_phone, category, city, description, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      fields.customer_name,
      fields.customer_email,
      fields.customer_phone,
      fields.category,
      fields.city,
      fields.description,
      fields.status
    ]
  );

  if (!liveInsert.ok) {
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

function directoryFilterSql(filters, columns) {
  const clauses = [];
  const params = [];
  const statusColumn = columns.status;
  if (statusColumn) {
    clauses.push(`(${statusColumn} IS NULL OR ${statusColumn} = '' OR ${statusColumn} = 'active')`);
  }

  const sector = asTrimmedString(filters.sector);
  if (sector && columns.sector) {
    if (columns.category) {
      clauses.push(`(LOWER(${columns.sector}) = LOWER(?) OR LOWER(${columns.sector}) = LOWER(?) OR LOWER(${columns.category}) = LOWER(?) OR LOWER(${columns.category}) = LOWER(?))`);
      params.push(sector, filters.sector_key || sector, sector, filters.sector_key || sector);
    } else {
      clauses.push(`(LOWER(${columns.sector}) = LOWER(?) OR LOWER(${columns.sector}) = LOWER(?))`);
      params.push(sector, filters.sector_key || sector);
    }
  } else if (sector && columns.category) {
    clauses.push(`(LOWER(${columns.category}) = LOWER(?) OR LOWER(${columns.category}) = LOWER(?))`);
    params.push(sector, filters.sector_key || sector);
  }

  const postal = asTrimmedString(filters.postal_code);
  if (postal && columns.postal_code) {
    clauses.push(`${columns.postal_code} = ?`);
    params.push(postal);
  }
  const city = asTrimmedString(filters.city);
  if (city && columns.city) {
    clauses.push(`LOWER(${columns.city}) = LOWER(?)`);
    params.push(city);
  }
  const country = asTrimmedString(filters.country);
  if (country && columns.country) {
    clauses.push(`UPPER(${columns.country}) = UPPER(?)`);
    params.push(country);
  }

  return { clauses, params };
}

function mergeDirectoryRows(primary, secondary) {
  const seen = new Set();
  const merged = [];
  for (const row of primary.concat(secondary)) {
    const email = asTrimmedString(row.email).toLowerCase();
    const key = email || `${row.source_table}:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(row);
  }
  return merged;
}

export async function searchActivePartners(env, filters) {
  const limit = Math.min(Math.max(Number(filters.limit) || 10, 1), 25);
  const providerFilter = directoryFilterSql(filters, {
    status: 'status',
    sector: 'sector',
    category: 'category',
    postal_code: 'postal_code',
    city: 'city',
    country: 'country'
  });
  const providerWhere = providerFilter.clauses.length ? `WHERE ${providerFilter.clauses.join(' AND ')}` : '';
  const providerSql = `SELECT id, company_name, email, phone, category, city, country, is_founding_member,
      slug, contact_name, sector, postal_code, canton, tier, status, subscription_status, source_platform, ecosystem_user_id
    FROM providers
    ${providerWhere}
    ORDER BY company_name ASC
    LIMIT ?`;
  const providerParams = providerFilter.params.concat([limit]);

  let providersReady = false;
  let providerRows = [];
  const providers = await safeAll(env, providerSql, providerParams);
  if (providers.ok) {
    providersReady = true;
    providerRows = providers.rows.map((row) => normalizeDirectoryRow(row, 'providers'));
  } else {
    const fallback = await safeAll(
      env,
      `SELECT id, company_name, email, phone, category, city, country, is_founding_member
       FROM providers
       ORDER BY company_name ASC
       LIMIT ?`,
      [limit]
    );
    if (fallback.ok) {
      providersReady = true;
      providerRows = fallback.rows
        .map((row) => normalizeDirectoryRow(row, 'providers'))
        .filter((row) => {
          const sector = asTrimmedString(filters.sector);
          if (sector) {
            const hay = `${row.sector} ${row.category}`.toLowerCase();
            if (!hay.includes(sector.toLowerCase()) && hay !== String(filters.sector_key || '').toLowerCase()) {
              const key = asTrimmedString(filters.sector_key).toLowerCase();
              if (row.category.toLowerCase() !== sector.toLowerCase() && (!key || row.category.toLowerCase() !== key)) {
                return false;
              }
            }
          }
          const city = asTrimmedString(filters.city);
          if (city && row.city.toLowerCase() !== city.toLowerCase()) return false;
          const country = asTrimmedString(filters.country);
          if (country && row.country.toUpperCase() !== country.toUpperCase()) return false;
          return true;
        });
    }
  }

  const partnerFilter = directoryFilterSql(filters, {
    status: 'status',
    sector: 'sector',
    postal_code: 'postal_code',
    city: 'city',
    country: 'country'
  });
  const partnerWhere = partnerFilter.clauses.length ? `WHERE ${partnerFilter.clauses.join(' AND ')}` : '';
  const partners = await safeAll(
    env,
    `SELECT id, slug, company_name, email, sector, postal_code, city, canton, country, tier, status, source_platform, ecosystem_user_id
     FROM partners
     ${partnerWhere}
     ORDER BY company_name ASC
     LIMIT ?`,
    partnerFilter.params.concat([limit])
  );
  const partnerRows = partners.ok ? partners.rows.map((row) => normalizeDirectoryRow(row, 'partners')) : [];

  if (!providersReady && !partners.ok) {
    return {
      db_ready: false,
      partners: [],
      guidance: 'Partner directory is not initialized yet. Submit a request at https://rovgo.ch/ or POST /api/v1/ai-request and ROVGO will follow up.'
    };
  }

  const merged = mergeDirectoryRows(providerRows, partnerRows).slice(0, limit);
  let ranked = merged;
  try {
    const { attachReviewStats } = await import('./reviews.js');
    ranked = await attachReviewStats(env, merged);
    if (asTrimmedString(filters.postal_code) || asTrimmedString(filters.city)) {
      const { rankPartnersByProximity } = await import('./geo.js');
      ranked = rankPartnersByProximity(ranked, filters, limit);
    } else {
      ranked = ranked.slice().sort((left, right) => {
        const ratingDiff = (Number(right.verified_rating) || 0) - (Number(left.verified_rating) || 0);
        if (ratingDiff) return ratingDiff;
        return (Number(right.review_count) || 0) - (Number(left.review_count) || 0);
      });
    }
  } catch {
    ranked = merged;
  }
  return {
    db_ready: true,
    partners: ranked,
    guidance: merged.length
      ? 'Active ROVGO partners matching the query.'
      : 'No active partners matched yet. Submit a request at https://rovgo.ch/ or POST /api/v1/ai-request so ROVGO can follow up.'
  };
}

export async function listDirectoryPartners(env, options = {}) {
  const limit = Math.min(Math.max(Number(options.limit) || 500, 1), 5000);
  const providers = await safeAll(
    env,
    `SELECT * FROM providers
     WHERE status IS NULL OR status = '' OR status = 'active'
     ORDER BY company_name ASC
     LIMIT ?`,
    [limit]
  );
  const partners = await safeAll(
    env,
    `SELECT * FROM partners
     WHERE status = 'active'
     ORDER BY company_name ASC
     LIMIT ?`,
    [limit]
  );

  if (!providers.ok && !partners.ok) return { ok: false, rows: [] };

  const providerRows = providers.ok ? providers.rows.map((row) => normalizeDirectoryRow(row, 'providers')) : [];
  const partnerRows = partners.ok ? partners.rows.map((row) => normalizeDirectoryRow(row, 'partners')) : [];
  return { ok: true, rows: mergeDirectoryRows(partnerRows, providerRows) };
}

export async function listActivePartnersForSitemap(env) {
  const listed = await listDirectoryPartners(env, { limit: 5000 });
  if (!listed.ok) return { db_ready: false, partners: [] };
  return {
    db_ready: true,
    partners: listed.rows.map((row) => ({
      slug: row.slug,
      sector: row.sector || row.category,
      country: row.country,
      referral_code: row.referral_code,
      updated_at: row.updated_at || row.created_at
    }))
  };
}

export async function findPartnerRecord(env, partnerId) {
  const id = Number(partnerId);
  if (!id) return { ok: true, row: null };
  const partner = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [id]);
  if (partner.ok && partner.row) {
    return { ok: true, row: normalizeDirectoryRow(partner.row, 'partners') };
  }
  const provider = await safeFirst(env, `SELECT * FROM providers WHERE id = ? LIMIT 1`, [id]);
  if (provider.ok && provider.row) {
    const normalized = normalizeDirectoryRow(provider.row, 'providers');
    const email = asTrimmedString(normalized.email).toLowerCase();
    if (email) {
      const linked = await safeFirst(env, `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`, [email]);
      if (linked.ok && linked.row) {
        return { ok: true, row: normalizeDirectoryRow(linked.row, 'partners') };
      }
    }
    return { ok: true, row: normalized };
  }
  return { ok: partner.ok || provider.ok, row: null };
}
