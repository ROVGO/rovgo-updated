import { looksLikeReferralCode } from './billing.js';
import { randomToken } from './crypto.js';
import {
  ensureSchemaForEnv,
  hasDb,
  safeFirst,
  safeRun
} from './db.js';
import { isIdentityBanned } from './bans.js';
import { creditStripeFreeDays } from './stripe-credits.js';
import { lockPriceForAccount } from './pricing.js';
import {
  SITE_ORIGIN,
  asTrimmedString,
  isValidEmail,
  isValidPhone,
  sanitizeLang,
  sanitizeLimited
} from './platform.js';

const GENERIC_DUPLICATE_MESSAGE =
  'Thank you. If this registration can be completed, you will receive the next steps. If you already registered with ROVGO, please use your existing access.';

function slugify(value) {
  const slug = asTrimmedString(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'treuhaender';
}

function honeypotFilled(body) {
  const traps = [body.website, body.company_website, body.hp, body.fax, body.homepage];
  return traps.some((value) => asTrimmedString(value));
}

function consentGiven(body) {
  const value = body.consent ?? body.privacy_consent ?? body.accept_terms ?? body.agb;
  if (value === true || value === 1) return true;
  const text = asTrimmedString(value).toLowerCase();
  return text === 'true' || text === '1' || text === 'yes' || text === 'on';
}

export function treuhaenderReferralCode() {
  return `TH-${randomToken(4).toUpperCase()}`;
}

export async function uniqueTreuhaenderCode(env) {
  for (let i = 0; i < 10; i += 1) {
    const code = treuhaenderReferralCode();
    const partner = await safeFirst(env, `SELECT id FROM partners WHERE referral_code = ? LIMIT 1`, [code]);
    if (partner.ok && partner.row) continue;
    const provider = await safeFirst(env, `SELECT id FROM providers WHERE referral_code = ? LIMIT 1`, [code]);
    if (!provider.ok || !provider.row) return code;
  }
  return `TH-${randomToken(6).toUpperCase()}`;
}

export function validateTreuhaenderRegistration(body = {}) {
  const errors = [];
  const company_name = sanitizeLimited(body.company_name || body.company || body.firm || body.name, 160, '');
  const contact_name = sanitizeLimited(body.contact_name || body.owner_name || body.name, 120, '');
  const email = sanitizeLimited(body.email, 254, '').toLowerCase();
  const phone = sanitizeLimited(body.phone, 32, '');
  const postal_code = sanitizeLimited(body.postal_code || body.plz, 16, '');
  const city = sanitizeLimited(body.city || body.ort, 80, '');
  const country = sanitizeLimited(body.country, 8, 'CH').toUpperCase() || 'CH';
  const language = sanitizeLang(body.language || body.lang);

  if (!company_name) errors.push('company_name');
  if (!isValidEmail(email)) errors.push('email');
  if (!phone || !isValidPhone(phone)) errors.push('phone');
  if (!city && !postal_code) errors.push('location');
  if (!consentGiven(body)) errors.push('consent');

  return {
    ok: errors.length === 0,
    errors,
    honeypot: honeypotFilled(body),
    record: {
      company_name,
      contact_name,
      email,
      phone,
      postal_code,
      city: city || postal_code,
      country,
      language,
      sector: 'L',
      partner_role: 'treuhaender'
    }
  };
}

async function emailTaken(env, email) {
  const provider = await safeFirst(env, `SELECT id FROM providers WHERE LOWER(email) = LOWER(?) LIMIT 1`, [email]);
  if (provider.ok && provider.row) return true;
  const partner = await safeFirst(env, `SELECT id FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`, [email]);
  return Boolean(partner.ok && partner.row);
}

export async function registerTreuhaender(env, body) {
  const schema = await ensureSchemaForEnv(env);
  if (!hasDb(env) || !schema.ok) {
    return { ok: false, status: 503, error: 'D1 is not available' };
  }

  const validation = validateTreuhaenderRegistration(body || {});
  if (validation.honeypot) {
    return { ok: true, status: 200, body: { ok: true, created: false, message: GENERIC_DUPLICATE_MESSAGE } };
  }
  if (!validation.ok) {
    return { ok: false, status: 400, error: 'Validation failed', fields: validation.errors };
  }

  const record = validation.record;
  if (await isIdentityBanned(env, { email: record.email, phone: record.phone })) {
    return { ok: true, status: 200, body: { ok: true, created: false, message: GENERIC_DUPLICATE_MESSAGE } };
  }
  if (await emailTaken(env, record.email)) {
    return { ok: true, status: 200, body: { ok: true, created: false, message: GENERIC_DUPLICATE_MESSAGE } };
  }

  const slug = `${slugify(record.company_name)}-${randomToken(2)}`;
  const referralCode = await uniqueTreuhaenderCode(env);
  const locked = await lockPriceForAccount(env, { country: record.country, email: '' });

  const providerInsert = await safeRun(
    env,
    `INSERT INTO providers (
      company_name, email, phone, category, city, country, is_founding_member,
      slug, contact_name, sector, postal_code, tier, status, subscription_status,
      referral_code, source_platform, partner_role, locked_price, locked_currency, updated_at
    ) VALUES (?, ?, ?, 'L', ?, ?, 1, ?, ?, 'L', ?, 'free', 'pending', 'free', ?, 'rovgo', 'treuhaender', ?, ?, datetime('now'))`,
    [
      record.company_name,
      record.email,
      record.phone,
      record.city,
      record.country,
      slug,
      record.contact_name,
      record.postal_code,
      referralCode,
      locked.price_chf,
      locked.currency
    ]
  );
  if (!providerInsert.ok) {
    return { ok: false, status: 500, error: 'Registration could not be stored' };
  }

  await safeRun(
    env,
    `INSERT INTO partners (
      slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
      tier, status, referral_code, source_platform, subscription_status, partner_role, locked_price, locked_currency
    ) VALUES (?, ?, ?, ?, ?, 'L', ?, ?, '', ?, 'free', 'pending', ?, 'rovgo', 'free', 'treuhaender', ?, ?)`,
    [
      slug,
      record.company_name,
      record.contact_name || record.company_name,
      record.email,
      record.phone,
      record.postal_code,
      record.city,
      record.country,
      referralCode,
      locked.price_chf,
      locked.currency
    ]
  );

  return {
    ok: true,
    status: 201,
    body: {
      ok: true,
      created: true,
      partner_role: 'treuhaender',
      company_name: record.company_name,
      referral_code: referralCode,
      referral_url: `${SITE_ORIGIN}/partner-werden?ref=${encodeURIComponent(referralCode)}`,
      reward: {
        type: 'subscription_free_days',
        days: 90,
        commission: '0%',
        trigger: '3 activated companies registered with this referral code'
      }
    }
  };
}

function addUtcDays(fromValue, days) {
  const now = Date.now();
  const parsed = fromValue ? Date.parse(fromValue) : NaN;
  const base = Number.isFinite(parsed) && parsed > now ? parsed : now;
  return new Date(base + (Number(days) || 0) * 24 * 60 * 60 * 1000).toISOString();
}

export function isFreePeriodActive(until, now = Date.now()) {
  const parsed = until ? Date.parse(until) : NaN;
  return Number.isFinite(parsed) && parsed > now;
}

const PAID_SUBSCRIPTION_STATUSES = new Set([
  'paid',
  'pro',
  'partner-pro',
  'tier1_29chf',
  'tier2_14chf',
  'tier3_7chf',
  '29',
  '14',
  '7'
]);

export function hasPaidStripeSubscription(row) {
  if (!row) return false;
  const subscription = asTrimmedString(row.subscription_status || row.tier).toLowerCase();
  if (PAID_SUBSCRIPTION_STATUSES.has(subscription)) return true;
  return Boolean(asTrimmedString(row.stripe_customer_id)) && subscription === 'active';
}

export function treuhaenderNeedsStandardRenewal(row, now = Date.now()) {
  if (!row) return false;
  if (asTrimmedString(row.partner_role).toLowerCase() !== 'treuhaender') return false;
  if (hasPaidStripeSubscription(row)) return false;
  if (isFreePeriodActive(row.subscription_free_until, now)) return false;
  return Number(row.treuhaender_reward_granted || 0) === 1 || Boolean(row.subscription_free_until);
}

export async function maybeExpireFreePeriod(env, row) {
  if (!row || !row.subscription_free_until) return row;
  if (isFreePeriodActive(row.subscription_free_until)) return row;
  return {
    ...row,
    free_period_expired: true,
    needs_standard_renewal: treuhaenderNeedsStandardRenewal(row),
    renewal_price_chf: row.locked_price == null ? 29 : Number(row.locked_price)
  };
}

async function countActivatedReferrals(env, referrerId) {
  const counted = await safeFirst(
    env,
    `SELECT COUNT(*) AS total FROM referrals WHERE referrer_partner_id = ? AND status = 'active'`,
    [referrerId]
  );
  return counted.ok && counted.row ? Number(counted.row.total) || 0 : 0;
}

export async function rewardTreuhaenderIfEligible(env, referrerInput) {
  if (!referrerInput) return { rewarded: false };
  const email = asTrimmedString(referrerInput.email).toLowerCase();
  let partner = null;
  if (referrerInput.id && email) {
    const byId = await safeFirst(
      env,
      `SELECT * FROM partners WHERE id = ? AND LOWER(email) = LOWER(?) LIMIT 1`,
      [referrerInput.id, email]
    );
    partner = byId.row;
  }
  if (!partner && email) {
    const byEmail = await safeFirst(env, `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`, [email]);
    partner = byEmail.row;
  }
  if (!partner) return { rewarded: false };
  if (asTrimmedString(partner.partner_role) !== 'treuhaender') return { rewarded: false, skipped: true };

  if (Number(partner.treuhaender_reward_granted || 0) === 1) {
    return { rewarded: false, already_granted: true, subscription_free_until: partner.subscription_free_until };
  }

  const activeCount = await countActivatedReferrals(env, partner.id);
  if (activeCount < 3) return { rewarded: false, active_referrals: activeCount };

  const claimed = await safeRun(
    env,
    `INSERT OR IGNORE INTO treuhaender_rewards (partner_id, days) VALUES (?, 90)`,
    [partner.id]
  );
  const inserted = Boolean(claimed.ok && claimed.result && Number(claimed.result.meta && claimed.result.meta.changes) === 1);
  if (!inserted) {
    const latest = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [partner.id]);
    return {
      rewarded: false,
      already_granted: true,
      subscription_free_until: latest.row ? latest.row.subscription_free_until : partner.subscription_free_until
    };
  }

  const nextUntil = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
  await safeRun(
    env,
    `UPDATE partners
     SET treuhaender_reward_granted = 1,
         status = 'active',
         subscription_status = 'trial_90d',
         subscription_free_until = ?,
         updated_at = datetime('now')
     WHERE id = ?`,
    [nextUntil, partner.id]
  );
  if (partner.email) {
    await safeRun(
      env,
      `UPDATE providers
       SET treuhaender_reward_granted = 1,
           status = 'active',
           subscription_status = 'trial_90d',
           subscription_free_until = ?,
           partner_role = 'treuhaender',
           updated_at = datetime('now')
       WHERE LOWER(email) = LOWER(?)`,
      [nextUntil, partner.email]
    );
  }

  await creditStripeFreeDays(env, { partnerId: partner.id, rewardKey: `treu:${partner.id}`, days: 90 });

  return {
    rewarded: true,
    days: 90,
    commission: 0,
    subscription_free_until: nextUntil
  };
}

export function isTreuhaenderCode(value) {
  const code = looksLikeReferralCode(value);
  return Boolean(code && /^TH-/i.test(code));
}
