import { FOUNDER_OFFER } from './pricing.js';
import { asTrimmedString } from './platform.js';
import { hasDb, safeAll } from './db.js';

export const FOUNDER_SPOTS_CACHE_CONTROL = 'public, max-age=60, stale-while-revalidate=300';

const BUSINESS_LIMIT = FOUNDER_OFFER.business_spots;
const PRIVATE_LIMIT = FOUNDER_OFFER.private_spots;
const TOTAL_LIMIT = FOUNDER_OFFER.total_spots;

function emptyCounts() {
  return {
    total_limit: TOTAL_LIMIT,
    business_limit: BUSINESS_LIMIT,
    private_limit: PRIVATE_LIMIT,
    business_claimed: 0,
    private_claimed: 0,
    business_remaining: BUSINESS_LIMIT,
    private_remaining: PRIVATE_LIMIT,
    total_remaining: TOTAL_LIMIT,
    live: true
  };
}

function isPrivateAccount(row) {
  const type = asTrimmedString(row && (row.account_type || row.accountType)).toLowerCase();
  if (['private', 'privat', 'individual', 'person', 'privatperson'].includes(type)) return true;
  if (['company', 'business', 'firma', 'unternehmen', 'commercial'].includes(type)) return false;
  const role = asTrimmedString(row && row.partner_role).toLowerCase();
  if (role === 'private' || role === 'individual') return true;
  const company = asTrimmedString(row && row.company_name);
  const contact = asTrimmedString(row && row.contact_name);
  if (/\b(gmbh|ag|sa|sarl|sàrl|ltd|llc|inc|kg|ug|bv|oy|ab|plc)\b/i.test(company)) return false;
  if (company && contact && company.toLowerCase() !== contact.toLowerCase()) return false;
  if (!company) return true;
  return Boolean(contact && company.toLowerCase() === contact.toLowerCase());
}

async function readRows(env, sql) {
  const result = await safeAll(env, sql);
  if (!result.ok) return [];
  return result.rows || [];
}

async function loadDirectoryRows(env) {
  const partnersWithType = await readRows(
    env,
    `SELECT email, company_name, contact_name, partner_role, account_type FROM partners`
  );
  const partners = partnersWithType.length
    ? partnersWithType
    : await readRows(env, `SELECT email, company_name, contact_name, partner_role FROM partners`);

  const providersWithType = await readRows(
    env,
    `SELECT email, company_name, contact_name, partner_role, account_type FROM providers`
  );
  const providers = providersWithType.length
    ? providersWithType
    : await readRows(env, `SELECT email, company_name, contact_name, partner_role FROM providers`);

  return partners.concat(providers);
}

export async function readFounderSpots(env) {
  const snapshot = emptyCounts();
  if (!FOUNDER_OFFER.enabled) {
    snapshot.business_remaining = 0;
    snapshot.private_remaining = 0;
    snapshot.total_remaining = 0;
    snapshot.live = false;
    return snapshot;
  }
  if (!hasDb(env)) return snapshot;

  try {
    const rows = await loadDirectoryRows(env);
    const seen = new Set();
    let business = 0;
    let priv = 0;
    for (const row of rows) {
      const email = asTrimmedString(row && row.email).toLowerCase();
      const key = email || `${asTrimmedString(row && row.company_name)}:${asTrimmedString(row && row.contact_name)}`;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (isPrivateAccount(row)) priv += 1;
      else business += 1;
    }
    snapshot.business_claimed = business;
    snapshot.private_claimed = priv;
    snapshot.business_remaining = Math.max(0, BUSINESS_LIMIT - business);
    snapshot.private_remaining = Math.max(0, PRIVATE_LIMIT - priv);
    snapshot.total_remaining = Math.max(0, TOTAL_LIMIT - (business + priv));
    return snapshot;
  } catch {
    return emptyCounts();
  }
}
