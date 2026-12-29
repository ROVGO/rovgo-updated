import { ensureSchemaForEnv, hasDb, safeAll, safeFirst } from './db.js';
import { readPricingConfig } from './pricing.js';
import { asTrimmedString } from './platform.js';
import { treuhaenderNeedsStandardRenewal } from './treuhaender.js';

const EXPORT_TABLES = [
  'providers',
  'partners',
  'requests',
  'pricing_config',
  'outreach_leads',
  'outreach_deliveries',
  'gold_partner_rewards',
  'referrals',
  'subscriptions',
  'payments',
  'matches',
  'treuhaender_rewards'
];

const REDACT_COLUMNS = new Set([
  'token_hash',
  'unsubscribe_token_hash',
  'password',
  'password_hash',
  'auth_token',
  'secret',
  'api_key'
]);

function sanitizeRow(row) {
  const next = {};
  for (const [key, value] of Object.entries(row || {})) {
    if (REDACT_COLUMNS.has(key)) continue;
    next[key] = value;
  }
  return next;
}

async function countSql(env, sql, params = []) {
  const row = await safeFirst(env, sql, params);
  return row.ok && row.row ? Number(row.row.total) || 0 : 0;
}

function isActiveSubscriber(row) {
  const status = asTrimmedString(row.status).toLowerCase();
  const subscription = asTrimmedString(row.subscription_status || row.tier).toLowerCase();
  if (status && status !== 'active') return false;
  return subscription && subscription !== 'free' && subscription !== 'pending';
}

export async function collectAdminAnalytics(env) {
  const schema = await ensureSchemaForEnv(env);
  if (!hasDb(env) || !schema.ok) {
    return { ok: false, status: 503, error: 'D1 is not available' };
  }

  const pricing = await readPricingConfig(env);
  const todayRequests = await countSql(
    env,
    `SELECT COUNT(*) AS total FROM requests WHERE date(created_at) = date('now')`
  );
  const totalRequests = await countSql(env, `SELECT COUNT(*) AS total FROM requests`);
  const activeCompanies = await countSql(
    env,
    `SELECT COUNT(*) AS total FROM partners WHERE status = 'active'`
  );
  const pendingCompanies = await countSql(
    env,
    `SELECT COUNT(*) AS total FROM partners WHERE status = 'pending'`
  );
  const treuhaenderCompanies = await countSql(
    env,
    `SELECT COUNT(*) AS total FROM partners WHERE partner_role = 'treuhaender'`
  );
  const outreachLeads = await countSql(env, `SELECT COUNT(*) AS total FROM outreach_leads`);
  const outreachSent = await countSql(
    env,
    `SELECT COUNT(*) AS total FROM outreach_deliveries WHERE status = 'sent' OR status = 'claimed' OR status = 'pending'`
  );

  const partners = await safeAll(env, `SELECT status, subscription_status, tier, locked_price, country, subscription_free_until, partner_role, treuhaender_reward_granted, stripe_customer_id FROM partners`);
  let estimated = 0;
  for (const row of partners.rows || []) {
    if (treuhaenderNeedsStandardRenewal(row)) {
      estimated += row.locked_price != null && Number(row.locked_price) > 0
        ? Number(row.locked_price)
        : pricing.prices.tier1;
      continue;
    }
    if (!isActiveSubscriber(row)) continue;
    const until = row.subscription_free_until ? Date.parse(row.subscription_free_until) : NaN;
    if (Number.isFinite(until) && until > Date.now()) continue;
    if (row.locked_price != null && Number(row.locked_price) > 0) {
      estimated += Number(row.locked_price);
    } else {
      estimated += pricing.prices.tier1;
    }
  }

  const paidPartners = (partners.rows || []).filter((row) => isActiveSubscriber(row)).length;
  const sourceRows = await safeAll(
    env,
    `SELECT date(created_at) AS day,
            CASE
              WHEN source LIKE 'ai-agent%' OR source LIKE 'mcp%' OR source = 'agent' THEN 'agent'
              ELSE 'web'
            END AS channel,
            COUNT(*) AS total
     FROM requests
     WHERE created_at >= datetime('now', '-30 day')
     GROUP BY 1, 2
     ORDER BY 1 ASC`
  );
  const webRequests = await countSql(
    env,
    `SELECT COUNT(*) AS total FROM requests
     WHERE source IS NULL OR (source NOT LIKE 'ai-agent%' AND source NOT LIKE 'mcp%' AND source != 'agent')`
  );
  const agentRequests = await countSql(
    env,
    `SELECT COUNT(*) AS total FROM requests
     WHERE source LIKE 'ai-agent%' OR source LIKE 'mcp%' OR source = 'agent'`
  );

  return {
    ok: true,
    generated_at: new Date().toISOString(),
    requests: {
      today: todayRequests,
      total: totalRequests,
      web: webRequests,
      agent: agentRequests
    },
    companies: {
      active: activeCompanies,
      pending: pendingCompanies,
      treuhaender: treuhaenderCompanies,
      paid: paidPartners
    },
    outreach: {
      leads: outreachLeads,
      deliveries_sent: outreachSent
    },
    revenue: {
      currency: pricing.currency,
      estimated_monthly_chf: Math.round(estimated * 100) / 100,
      mrr_chf: Math.round(estimated * 100) / 100,
      pricing: pricing.prices
    },
    series: sourceRows.ok ? sourceRows.rows : []
  };
}

export async function exportDatabaseBackup(env) {
  const schema = await ensureSchemaForEnv(env);
  if (!hasDb(env) || !schema.ok) {
    return { ok: false, status: 503, error: 'D1 is not available' };
  }

  const tables = {};
  for (const table of EXPORT_TABLES) {
    const listed = await safeAll(env, `SELECT * FROM ${table}`);
    tables[table] = listed.ok ? listed.rows.map(sanitizeRow) : [];
  }

  const stamp = new Date().toISOString().slice(0, 10);
  return {
    ok: true,
    filename: `rovgo-db-backup-${stamp}.json`,
    payload: {
      exported_at: new Date().toISOString(),
      platform: 'ROVGO.CH',
      tables
    }
  };
}
