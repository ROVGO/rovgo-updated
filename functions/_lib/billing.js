import {
  sendCheckoutReminderEmail,
  sendGoldPartnerRewardEmail,
  sendPartnerProReminderEmail,
  sendSwissInvoiceEmail
} from './brevo.js';
import {
  constantTimeEqual,
  hmacSha256Hex,
  randomToken
} from './crypto.js';
import {
  ensureSchemaForEnv,
  hasDb,
  safeAll,
  safeFirst,
  safeRun
} from './db.js';
import { notifyActivatedPartnerIndexNow } from './indexnow.js';
import {
  completeLeadUnlock,
  completeVip499Invoice,
  expireLeadUnlock,
  expireVipCheckout,
  releaseVip499Subscription
} from './paid-leads.js';
import {
  BUSINESS_PLAN_PRICES,
  SERVICE_COUNTRY_TIERS,
  lockPriceForAccount,
  readPricingConfig,
  subscriptionPriceForCountry
} from './pricing.js';
import {
  STRIPE_PAYMENT_LINKS,
  SWISS_QR_BILL,
  asTrimmedString,
  isValidEmail,
  resolveSector,
  sanitizeLimited
} from './platform.js';

const STRIPE_TOLERANCE_SECONDS = 5 * 60;
const PAID_TIERS = new Set(['pro', 'partner-pro', 'tier1_29chf', 'tier2_14chf', 'tier3_7chf', '29', '14', '7']);

export function stripeWebhookSecret(env) {
  return env && env.STRIPE_WEBHOOK_SECRET ? String(env.STRIPE_WEBHOOK_SECRET).trim() : '';
}

function parseStripeSignatureHeader(header) {
  const items = String(header || '').split(',').map((part) => part.trim()).filter(Boolean);
  let timestamp = '';
  const signatures = [];
  for (const item of items) {
    const eq = item.indexOf('=');
    if (eq < 1) continue;
    const key = item.slice(0, eq);
    const value = item.slice(eq + 1);
    if (key === 't') timestamp = value;
    if (key === 'v1' && value) signatures.push(value);
  }
  return { timestamp, signatures };
}

export async function verifyStripeSignature(rawBody, header, secret, nowMs = Date.now()) {
  if (!secret) return { ok: false, status: 503, error: 'STRIPE_WEBHOOK_SECRET is not configured' };
  if (!header) return { ok: false, status: 400, error: 'Missing Stripe-Signature header' };

  const parsed = parseStripeSignatureHeader(header);
  const timestamp = Number(parsed.timestamp);
  if (!parsed.timestamp || !Number.isFinite(timestamp) || !parsed.signatures.length) {
    return { ok: false, status: 400, error: 'Invalid Stripe-Signature header' };
  }

  const age = Math.abs(Math.floor(nowMs / 1000) - timestamp);
  if (age > STRIPE_TOLERANCE_SECONDS) {
    return { ok: false, status: 401, error: 'Stripe signature timestamp is outside the tolerance window' };
  }

  const expected = await hmacSha256Hex(secret, `${parsed.timestamp}.${rawBody}`);
  let matched = false;
  for (const candidate of parsed.signatures) {
    if (await constantTimeEqual(candidate, expected)) matched = true;
  }
  if (!matched) return { ok: false, status: 401, error: 'Invalid Stripe signature' };
  return { ok: true, timestamp };
}

export function amountToChf(amount, currency) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return null;
  const code = asTrimmedString(currency).toUpperCase() || 'CHF';
  const major = numeric >= 100 && Number.isInteger(numeric) ? numeric / 100 : numeric;
  if (code && code !== 'CHF') return major;
  if (major === 29 || major === 14 || major === 7) return major;
  if (numeric === 29 || numeric === 14 || numeric === 7) return numeric;
  return major;
}

export function tierFromAmount(amountChf, prices = { tier1: 29, tier2: 14, tier3: 7 }) {
  const amount = Number(amountChf);
  const tier2 = Number(prices.tier2) || 14;
  const tier3 = Number(prices.tier3) || 7;
  const tier1 = Number(prices.tier1) || 29;
  if (amount === tier2 || amount === 14) {
    return { tier: 'tier2_14chf', amount: tier2, label: `${tier2} CHF / Monat` };
  }
  if (amount === tier3 || amount === 7) {
    return { tier: 'tier3_7chf', amount: tier3, label: `${tier3} CHF / Monat` };
  }
  return { tier: 'tier1_29chf', amount: tier1, label: `${tier1} CHF / Monat` };
}

export async function tierFromAmountForEnv(env, amountChf) {
  const config = await readPricingConfig(env);
  return tierFromAmount(amountChf, config.prices);
}

export function paymentLinkForAmount(amountChf) {
  const amount = Number(amountChf);
  if (amount === 14) return STRIPE_PAYMENT_LINKS[14];
  if (amount === 7) return STRIPE_PAYMENT_LINKS[7];
  return STRIPE_PAYMENT_LINKS[29];
}

export async function createProviderSubscriptionCheckout(env, input = {}, pricing) {
  const secret = asTrimmedString(env && env.STRIPE_SECRET_KEY);
  if (!secret) return { ok: false, error: 'stripe_not_configured' };

  const email = sanitizeLimited(input.email, 254, '').toLowerCase();
  if (!isValidEmail(email)) return { ok: false, error: 'invalid_email' };

  if (!pricing || !pricing.tier_id || !pricing.currency) return { ok: false, error: 'invalid_price' };
  const amount = Math.round(Number(pricing.amount) * 100);
  if (!Number.isInteger(amount) || amount < 50) return { ok: false, error: 'invalid_price' };

  const metadata = {
    rovgo_kind: 'subscription',
    subscription_plan_id: pricing.tier_id,
    subscription_plan: pricing.plan || input.subscription_plan || 'basic',
    subscription_amount_minor: amount,
    subscription_currency: pricing.currency,
    subscription_interval: pricing.interval === 'yearly' ? 'yearly' : 'monthly',
    country: pricing.country,
    account_type: pricing.account_type,
    email,
    company_name: sanitizeLimited(input.company_name, 160, ''),
    phone: sanitizeLimited(input.phone, 32, ''),
    sector: sanitizeLimited(input.sector, 80, ''),
    postal_code: sanitizeLimited(input.postal_code, 16, ''),
    city: sanitizeLimited(input.city, 80, ''),
    referred_by: looksLikeReferralCode(input.referred_by),
    source_platform: 'rovgo'
  };
  const form = new URLSearchParams({
    mode: 'subscription',
    customer_email: email,
    client_reference_id: email,
    success_url: `https://rovgo.ch/partner-werden?checkout=success&lang=${encodeURIComponent(input.language || 'de')}`,
    cancel_url: `https://rovgo.ch/partner-werden?checkout=cancelled&lang=${encodeURIComponent(input.language || 'de')}`,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': pricing.currency.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(amount),
    'line_items[0][price_data][recurring][interval]': pricing.interval === 'yearly' ? 'year' : 'month',
    'line_items[0][price_data][product_data][name]': `ROVGO ${String(pricing.plan || input.subscription_plan || 'basic').toUpperCase()} subscription`
  });
  for (const [key, value] of Object.entries(metadata)) {
    if (!value) continue;
    form.set(`metadata[${key}]`, String(value));
    form.set(`subscription_data[metadata][${key}]`, String(value));
  }

  try {
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: form.toString()
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.url) {
      return { ok: false, error: 'stripe_checkout_failed', status: 502 };
    }
    return { ok: true, url: payload.url, pricing };
  } catch {
    return { ok: false, error: 'stripe_checkout_unavailable', status: 502 };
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

function referralCodeCandidate() {
  return `RVG${randomToken(4).toUpperCase()}`;
}

export function looksLikeReferralCode(value) {
  const code = asTrimmedString(value);
  if (!code || /^\d+$/.test(code)) return '';
  if (code.toLowerCase() === 'rovgo') return '';
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(code)) return '';
  return code;
}

function sourcePlatformFrom(object, metadata) {
  const raw = asTrimmedString(
    (metadata && (metadata.source_platform || metadata.sourcePlatform)) ||
    (object && object.client_reference_id) ||
    ''
  ).toLowerCase();
  if (!raw || raw === 'rovgo') return 'rovgo';
  if (/^[a-z0-9_-]{2,40}$/.test(raw)) return raw;
  return 'rovgo';
}

function paymentMethodFromSession(session) {
  const types = Array.isArray(session && session.payment_method_types)
    ? session.payment_method_types.map((item) => String(item).toLowerCase())
    : [];
  if (types.includes('twint') && !types.includes('card')) return 'TWINT';
  if (types.includes('twint')) return 'Stripe / TWINT';
  return 'Stripe';
}

function invoiceNumber(eventId, paymentId) {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = String(paymentId || eventId || randomToken(3)).replace(/[^A-Za-z0-9]/g, '').slice(-8).toUpperCase();
  return `ROVGO-${stamp}-${suffix}`;
}

async function findPaymentByEvent(env, eventId) {
  return safeFirst(env, `SELECT * FROM payments WHERE stripe_event_id = ? LIMIT 1`, [eventId]);
}

async function findSuccessfulSessionPayment(env, sessionId) {
  if (!sessionId) return { ok: true, row: null };
  return safeFirst(
    env,
    `SELECT * FROM payments WHERE stripe_session_id = ? AND status = 'paid' LIMIT 1`,
    [sessionId]
  );
}

async function insertPayment(env, record) {
  return safeRun(
    env,
    `INSERT INTO payments (
      stripe_event_id, stripe_session_id, partner_id, amount_chf, currency, tier, status, source_platform
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.stripe_event_id,
      record.stripe_session_id || '',
      record.partner_id || null,
      record.amount_chf == null ? null : record.amount_chf,
      record.currency || 'CHF',
      record.tier || '',
      record.status || 'pending',
      record.source_platform || 'rovgo'
    ]
  );
}

async function uniqueSlug(env, base) {
  let slug = slugify(base);
  for (let i = 0; i < 8; i += 1) {
    const candidate = i === 0 ? slug : `${slug}-${randomToken(2)}`;
    const existing = await safeFirst(env, `SELECT id FROM partners WHERE slug = ? LIMIT 1`, [candidate]);
    if (existing.ok && !existing.row) return candidate;
  }
  return `${slug}-${randomToken(4)}`;
}

export async function uniqueReferralCode(env) {
  for (let i = 0; i < 8; i += 1) {
    const code = referralCodeCandidate();
    const partner = await safeFirst(env, `SELECT id FROM partners WHERE referral_code = ? LIMIT 1`, [code]);
    if (!(partner.ok && !partner.row)) continue;
    const provider = await safeFirst(env, `SELECT id FROM providers WHERE referral_code = ? LIMIT 1`, [code]);
    if (provider.ok && !provider.row) return code;
    if (!provider.ok) return code;
  }
  return `RVG${randomToken(6).toUpperCase()}`;
}

async function findPartnerByEmail(env, email) {
  return safeFirst(
    env,
    `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [email]
  );
}

async function findProviderByEmail(env, email) {
  return safeFirst(
    env,
    `SELECT * FROM providers WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [email]
  );
}

async function upsertProviderRow(env, input, partner) {
  const email = sanitizeLimited(input.email, 254, '').toLowerCase();
  if (!email) return { ok: false };
  const category = sanitizeLimited(input.sector || input.category, 80, 'general') || 'general';
  const city = sanitizeLimited(input.city, 80, '') || sanitizeLimited(input.postal_code, 16, '') || 'Switzerland';
  const existing = await safeFirst(env, `SELECT * FROM providers WHERE LOWER(email) = LOWER(?) LIMIT 1`, [email]);
  const sourcePlatform = sanitizeLimited(input.source_platform, 40, 'rovgo') || 'rovgo';
  const tier = sanitizeLimited(input.tier, 40, 'free') || 'free';

  if (existing.ok && existing.row) {
    await safeRun(
      env,
      `UPDATE providers
       SET company_name = COALESCE(NULLIF(?, ''), company_name),
           phone = COALESCE(NULLIF(?, ''), phone),
           category = COALESCE(NULLIF(?, ''), category),
           city = COALESCE(NULLIF(?, ''), city),
           country = COALESCE(NULLIF(?, ''), country),
           sector = COALESCE(NULLIF(?, ''), sector),
           postal_code = COALESCE(NULLIF(?, ''), postal_code),
           slug = COALESCE(NULLIF(?, ''), slug),
           contact_name = COALESCE(NULLIF(?, ''), contact_name),
           tier = ?,
           status = 'active',
           subscription_status = ?,
           stripe_customer_id = COALESCE(NULLIF(?, ''), stripe_customer_id),
           referral_code = COALESCE(NULLIF(?, ''), referral_code),
           referred_by = COALESCE(NULLIF(referred_by, ''), NULLIF(?, '')),
           source_platform = COALESCE(NULLIF(?, ''), source_platform, 'rovgo'),
           updated_at = datetime('now')
       WHERE id = ?`,
      [
        sanitizeLimited(input.company_name || input.name, 160, ''),
        sanitizeLimited(input.phone, 32, ''),
        category,
        city,
        sanitizeLimited(input.country, 8, '').toUpperCase(),
        category,
        sanitizeLimited(input.postal_code, 16, ''),
        partner && partner.slug ? partner.slug : '',
        sanitizeLimited(input.name, 120, ''),
        tier,
        tier,
        sanitizeLimited(input.stripe_customer_id, 80, ''),
        partner && partner.referral_code ? partner.referral_code : '',
        looksLikeReferralCode(input.referred_by),
        sourcePlatform,
        existing.row.id
      ]
    );
    const refreshed = await safeFirst(env, `SELECT * FROM providers WHERE id = ? LIMIT 1`, [existing.row.id]);
    return { ok: true, provider: refreshed.row };
  }

  const inserted = await safeRun(
    env,
    `INSERT INTO providers (
      company_name, email, phone, category, city, country, is_founding_member,
      slug, contact_name, sector, postal_code, canton, tier, status, subscription_status,
      stripe_customer_id, referral_code, referred_by, source_platform
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
    [
      sanitizeLimited(input.company_name || input.name, 160, '') || email.split('@')[0],
      email,
      sanitizeLimited(input.phone, 32, ''),
      category,
      city,
      sanitizeLimited(input.country, 8, 'CH').toUpperCase() || 'CH',
      partner && partner.slug ? partner.slug : slugify(input.company_name || email),
      sanitizeLimited(input.name, 120, ''),
      category,
      sanitizeLimited(input.postal_code, 16, ''),
      sanitizeLimited(input.canton, 8, ''),
      tier,
      tier,
      sanitizeLimited(input.stripe_customer_id, 80, ''),
      partner && partner.referral_code ? partner.referral_code : '',
      looksLikeReferralCode(input.referred_by),
      sourcePlatform
    ]
  );
  if (!inserted.ok) return { ok: false };
  const created = await safeFirst(env, `SELECT * FROM providers WHERE LOWER(email) = LOWER(?) LIMIT 1`, [email]);
  return { ok: true, provider: created.row };
}

async function upsertSubscription(env, record) {
  const email = sanitizeLimited(record.email, 254, '').toLowerCase();
  const existing = email
    ? await safeFirst(
      env,
      `SELECT id FROM subscriptions WHERE LOWER(email) = LOWER(?) AND source_platform = ? ORDER BY id DESC LIMIT 1`,
      [email, record.source_platform || 'rovgo']
    )
    : { ok: true, row: null };

  if (existing.ok && existing.row) {
    return safeRun(
      env,
      `UPDATE subscriptions
       SET partner_id = COALESCE(?, partner_id),
           provider_id = COALESCE(?, provider_id),
           stripe_customer_id = COALESCE(NULLIF(?, ''), stripe_customer_id),
           stripe_session_id = COALESCE(NULLIF(?, ''), stripe_session_id),
           tier = ?,
           status = ?,
           amount_chf = ?,
           currency = ?,
           source_platform = ?,
           updated_at = datetime('now')
       WHERE id = ?`,
      [
        record.partner_id || null,
        record.provider_id || null,
        record.stripe_customer_id || '',
        record.stripe_session_id || '',
        record.tier || '',
        record.status || 'active',
        record.amount_chf == null ? null : record.amount_chf,
        record.currency || 'CHF',
        record.source_platform || 'rovgo',
        existing.row.id
      ]
    );
  }

  return safeRun(
    env,
    `INSERT INTO subscriptions (
      partner_id, provider_id, email, stripe_customer_id, stripe_session_id, tier, status, amount_chf, currency, source_platform
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.partner_id || null,
      record.provider_id || null,
      email,
      record.stripe_customer_id || '',
      record.stripe_session_id || '',
      record.tier || '',
      record.status || 'active',
      record.amount_chf == null ? null : record.amount_chf,
      record.currency || 'CHF',
      record.source_platform || 'rovgo'
    ]
  );
}

async function findPartnerByReferralCode(env, code) {
  const referral = looksLikeReferralCode(code);
  if (!referral) return { ok: true, row: null };
  const partner = await safeFirst(
    env,
    `SELECT * FROM partners WHERE referral_code = ? OR slug = ? LIMIT 1`,
    [referral, referral]
  );
  if (partner.ok && partner.row) return partner;
  return safeFirst(
    env,
    `SELECT * FROM providers WHERE referral_code = ? OR slug = ? LIMIT 1`,
    [referral, referral]
  );
}

export async function upsertActivePartner(env, input) {
  const email = sanitizeLimited(input.email, 254, '').toLowerCase();
  if (!isValidEmail(email)) {
    return { ok: false, error: 'customer email missing' };
  }

  let existing = await findPartnerByEmail(env, email);
  const referredBy = looksLikeReferralCode(input.referred_by);
  const sectorResolved = resolveSector(input.sector);
  const sector = sectorResolved ? sectorResolved.key : sanitizeLimited(input.sector, 80, 'ROVGO') || 'ROVGO';
  const company = sanitizeLimited(input.company_name || input.name, 160, '') || email.split('@')[0];
  const contact = sanitizeLimited(input.name, 120, '');
  const tierInfo = tierFromAmount(input.amount_chf);
  const nowTier = input.tier || tierInfo.tier;

  if (!(existing.ok && existing.row)) {
    const provider = await findProviderByEmail(env, email);
    if (provider.ok && provider.row) {
      const slug = await uniqueSlug(env, provider.row.slug || provider.row.company_name || company);
      const referralCode = provider.row.referral_code || await uniqueReferralCode(env);
      await safeRun(
        env,
        `INSERT INTO partners (
          slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
          tier, status, referral_code, referred_by, stripe_customer_id, source_platform, subscription_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
        [
          slug,
          provider.row.company_name || company,
          provider.row.contact_name || contact,
          email,
          provider.row.phone || sanitizeLimited(input.phone, 32, ''),
          provider.row.sector || provider.row.category || sector,
          provider.row.postal_code || sanitizeLimited(input.postal_code, 16, ''),
          provider.row.city || sanitizeLimited(input.city, 80, '') || 'Switzerland',
          provider.row.canton || '',
          provider.row.country || 'CH',
          nowTier,
          referralCode,
          referredBy,
          sanitizeLimited(input.stripe_customer_id, 80, ''),
          sanitizeLimited(input.source_platform, 40, 'rovgo') || 'rovgo',
          nowTier
        ]
      );
      existing = await findPartnerByEmail(env, email);
    }
  }

  if (existing.ok && existing.row) {
    const referralCode = existing.row.referral_code || await uniqueReferralCode(env);
    await safeRun(
      env,
      `UPDATE partners
       SET status = 'active',
           tier = ?,
           contact_name = COALESCE(NULLIF(?, ''), contact_name),
           company_name = COALESCE(NULLIF(?, ''), company_name),
           phone = COALESCE(NULLIF(?, ''), phone),
           sector = COALESCE(NULLIF(?, ''), sector),
           postal_code = COALESCE(NULLIF(?, ''), postal_code),
           city = COALESCE(NULLIF(?, ''), city),
           country = COALESCE(NULLIF(?, ''), country),
           referral_code = ?,
           referred_by = COALESCE(NULLIF(referred_by, ''), NULLIF(?, '')),
           stripe_customer_id = COALESCE(NULLIF(?, ''), stripe_customer_id),
           source_platform = COALESCE(NULLIF(?, ''), source_platform, 'rovgo'),
           subscription_status = ?,
           updated_at = datetime('now')
       WHERE id = ?`,
      [
        nowTier,
        contact,
        company,
        sanitizeLimited(input.phone, 32, ''),
        sector,
        sanitizeLimited(input.postal_code, 16, ''),
        sanitizeLimited(input.city, 80, ''),
        sanitizeLimited(input.country, 8, '').toUpperCase(),
        referralCode,
        referredBy,
        sanitizeLimited(input.stripe_customer_id, 80, ''),
        sanitizeLimited(input.source_platform, 40, 'rovgo') || 'rovgo',
        nowTier,
        existing.row.id
      ]
    );
    const refreshed = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [existing.row.id]);
    const partner = refreshed.row;
    await upsertProviderRow(env, { ...input, email, tier: nowTier }, partner);
    return { ok: true, partner, created: false };
  }

  const slug = await uniqueSlug(env, company);
  const referralCode = await uniqueReferralCode(env);
  const inserted = await safeRun(
    env,
    `INSERT INTO partners (
      slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
      tier, status, referral_code, referred_by, stripe_customer_id, source_platform, subscription_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
    [
      slug,
      company,
      contact,
      email,
      sanitizeLimited(input.phone, 32, ''),
      sector,
      sanitizeLimited(input.postal_code, 16, ''),
      sanitizeLimited(input.city, 80, ''),
      sanitizeLimited(input.canton, 8, ''),
      sanitizeLimited(input.country, 8, 'CH').toUpperCase() || 'CH',
      nowTier,
      referralCode,
      referredBy,
      sanitizeLimited(input.stripe_customer_id, 80, ''),
      sanitizeLimited(input.source_platform, 40, 'rovgo') || 'rovgo',
      nowTier
    ]
  );
  if (!inserted.ok) {
    const providerOnly = await upsertProviderRow(env, { ...input, email, tier: nowTier }, null);
    if (providerOnly.ok && providerOnly.provider) {
      return { ok: true, partner: providerOnly.provider, created: true };
    }
    return { ok: false, error: 'partner insert failed' };
  }
  const created = await safeFirst(env, `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`, [email]);
  await upsertProviderRow(env, { ...input, email, tier: nowTier }, created.row);
  return { ok: true, partner: created.row, created: true };
}

function addUtcDays(fromValue, days) {
  const now = Date.now();
  const parsed = fromValue ? Date.parse(fromValue) : NaN;
  const base = Number.isFinite(parsed) && parsed > now ? parsed : now;
  return new Date(base + (Number(days) || 0) * 24 * 60 * 60 * 1000).toISOString();
}

async function resolveReferrerPartner(env, referrer) {
  if (!referrer) return null;

  const email = asTrimmedString(referrer.email).toLowerCase();
  const referral = looksLikeReferralCode(referrer.referral_code);
  const slug = asTrimmedString(referrer.slug);

  // providers.id and partners.id are independent sequences. Never treat a
  // providers row id as a partners id.
  if (email) {
    const byEmail = await findPartnerByEmail(env, email);
    if (byEmail.ok && byEmail.row) return byEmail.row;
  }

  if (referral || slug) {
    const byCode = await safeFirst(
      env,
      `SELECT * FROM partners WHERE referral_code = ? OR slug = ? LIMIT 1`,
      [referral || slug, slug || referral]
    );
    if (byCode.ok && byCode.row) {
      if (!email || asTrimmedString(byCode.row.email).toLowerCase() === email) {
        return byCode.row;
      }
    }
  }

  if (referrer.id && email) {
    const byIdAndEmail = await safeFirst(
      env,
      `SELECT * FROM partners WHERE id = ? AND LOWER(email) = LOWER(?) LIMIT 1`,
      [referrer.id, email]
    );
    if (byIdAndEmail.ok && byIdAndEmail.row) return byIdAndEmail.row;
  }

  return null;
}

async function countActiveReferrals(env, referrerId) {
  const counted = await safeFirst(
    env,
    `SELECT COUNT(*) AS total FROM referrals WHERE referrer_partner_id = ? AND status = 'active'`,
    [referrerId]
  );
  return counted.ok && counted.row ? Number(counted.row.total) || 0 : 0;
}

async function claimedRewardCount(env, referrerId) {
  const counted = await safeFirst(
    env,
    `SELECT COUNT(*) AS total FROM gold_partner_rewards WHERE referrer_partner_id = ?`,
    [referrerId]
  );
  return counted.ok && counted.row ? Number(counted.row.total) || 0 : 0;
}

async function markNextReferralsRewarded(env, referrerId) {
  const pending = await safeAll(
    env,
    `SELECT id FROM referrals
     WHERE referrer_partner_id = ? AND status = 'active' AND rewarded = 0
     ORDER BY id ASC
     LIMIT 3`,
    [referrerId]
  );
  if (!pending.ok || pending.rows.length < 3) return false;
  const ids = pending.rows.map((row) => Number(row.id));
  await safeRun(
    env,
    `UPDATE referrals SET rewarded = 1 WHERE id IN (?, ?, ?) AND rewarded = 0`,
    ids
  );
  return true;
}

async function markGoldPartnerFlag(env, partner) {
  await safeRun(
    env,
    `UPDATE partners SET gold_partner = 1, updated_at = datetime('now') WHERE id = ?`,
    [partner.id]
  );
  if (partner.email) {
    await safeRun(
      env,
      `UPDATE providers SET gold_partner = 1, updated_at = datetime('now') WHERE LOWER(email) = LOWER(?)`,
      [partner.email]
    );
  }
}

async function extendGoldPartnerSubscription(env, partner, days) {
  const email = asTrimmedString(partner.email).toLowerCase();
  const nextUntil = addUtcDays(partner.subscription_free_until, days);

  await safeRun(
    env,
    `UPDATE partners
     SET gold_partner = 1,
         subscription_free_until = ?,
         updated_at = datetime('now')
     WHERE id = ?`,
    [nextUntil, partner.id]
  );

  if (email) {
    await safeRun(
      env,
      `UPDATE providers
       SET gold_partner = 1,
           subscription_free_until = ?,
           updated_at = datetime('now')
       WHERE LOWER(email) = LOWER(?)`,
      [nextUntil, email]
    );
  }

  const existing = email
    ? await safeFirst(
      env,
      `SELECT * FROM subscriptions WHERE LOWER(email) = LOWER(?) ORDER BY id DESC LIMIT 1`,
      [email]
    )
    : { ok: true, row: null };

  if (existing.ok && existing.row) {
    const subscriptionUntil = addUtcDays(existing.row.free_until || partner.subscription_free_until, days);
    await safeRun(
      env,
      `UPDATE subscriptions
       SET partner_id = COALESCE(partner_id, ?),
           gold_partner = 1,
           free_until = ?,
           updated_at = datetime('now')
       WHERE id = ?`,
      [partner.id, subscriptionUntil, existing.row.id]
    );
    return subscriptionUntil;
  }

  const provider = email ? await findProviderByEmail(env, email) : { row: null };
  await safeRun(
    env,
    `INSERT INTO subscriptions (
      partner_id, provider_id, email, tier, status, amount_chf, source_platform, free_until, gold_partner
    ) VALUES (?, ?, ?, ?, 'active', NULL, 'rovgo', ?, 1)`,
    [
      partner.id,
      provider.row ? provider.row.id : null,
      email,
      partner.tier || partner.subscription_status || 'free',
      nextUntil
    ]
  );
  return nextUntil;
}

async function activateReferral(env, partner) {
  const code = looksLikeReferralCode(partner && partner.referred_by);
  if (!code || !partner) return { rewarded: false };
  const referrerLookup = await findPartnerByReferralCode(env, code);
  const referrerRow = referrerLookup.row;
  const referrer = await resolveReferrerPartner(env, referrerRow);
  if (!referrer || Number(referrer.id) === Number(partner.id)) return { rewarded: false };
  if (asTrimmedString(referrer.email).toLowerCase() === asTrimmedString(partner.email).toLowerCase()) {
    return { rewarded: false };
  }

  const existing = await safeFirst(
    env,
    `SELECT * FROM referrals WHERE referrer_partner_id = ? AND referred_partner_id = ? LIMIT 1`,
    [referrer.id, partner.id]
  );
  if (existing.ok && existing.row) {
    if (existing.row.status !== 'active') {
      await safeRun(env, `UPDATE referrals SET status = 'active' WHERE id = ?`, [existing.row.id]);
    }
  } else {
    await safeRun(
      env,
      `INSERT INTO referrals (referrer_partner_id, referred_partner_id, status, rewarded)
       VALUES (?, ?, 'active', 0)`,
      [referrer.id, partner.id]
    );
  }

  if (asTrimmedString(referrer.partner_role) === 'treuhaender') {
    try {
      const treu = await import('./treuhaender.js');
      return treu.rewardTreuhaenderIfEligible(env, referrer);
    } catch {
      return { rewarded: false };
    }
  }

  return rewardGoldPartner(env, referrer);
}

async function claimRewardSlot(env, referrerId, rewardIndex) {
  const inserted = await safeRun(
    env,
    `INSERT OR IGNORE INTO gold_partner_rewards (referrer_partner_id, reward_index, months, days)
     VALUES (?, ?, 3, 90)`,
    [referrerId, rewardIndex]
  );
  return Boolean(inserted.ok && inserted.result && Number(inserted.result.meta && inserted.result.meta.changes) === 1);
}

export async function rewardGoldPartner(env, referrerInput) {
  const referrer = await resolveReferrerPartner(env, referrerInput);
  if (!referrer || !referrer.id) {
    return { rewarded: false, rewards: 0, free_months_earned: 0 };
  }

  let rewards = 0;
  for (let round = 0; round < 20; round += 1) {
    const latest = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [referrer.id]);
    const partner = latest.row || referrer;
    const activeCount = await countActiveReferrals(env, partner.id);
    const due = Math.floor(activeCount / 3);
    const claimed = await claimedRewardCount(env, partner.id);
    const monthsAlready = Math.floor(Number(partner.free_months_earned || 0) / 3);

    if (due <= 0 && monthsAlready <= 0) break;

    // Complete a reward that previously added free months but missed the
    // idempotent ledger, gold_partner flag, or 90 subscription days.
    if (claimed < monthsAlready) {
      const legacyIndex = claimed + 1;
      const claimedLegacy = await claimRewardSlot(env, partner.id, legacyIndex);
      if (!claimedLegacy) {
        const afterClaim = await claimedRewardCount(env, partner.id);
        if (afterClaim <= claimed) break;
        continue;
      }
      const refreshedLegacy = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [partner.id]);
      await extendGoldPartnerSubscription(env, refreshedLegacy.row || partner, 90);
      await markNextReferralsRewarded(env, partner.id);
      continue;
    }

    if (due <= claimed) {
      if (claimed > 0 && Number(partner.gold_partner || 0) !== 1) {
        await markGoldPartnerFlag(env, partner);
      }
      break;
    }

    const nextIndex = claimed + 1;
    const claimedNow = await claimRewardSlot(env, partner.id, nextIndex);
    if (!claimedNow) {
      const afterClaim = await claimedRewardCount(env, partner.id);
      if (afterClaim <= claimed) break;
      continue;
    }

    const grantMonths = monthsAlready < nextIndex;
    if (grantMonths) {
      await safeRun(
        env,
        `UPDATE partners
         SET free_months_earned = free_months_earned + 3,
             gold_partner = 1,
             updated_at = datetime('now')
         WHERE id = ?`,
        [partner.id]
      );
      if (partner.email) {
        await safeRun(
          env,
          `UPDATE providers
           SET free_months_earned = COALESCE(free_months_earned, 0) + 3,
               gold_partner = 1,
               updated_at = datetime('now')
           WHERE LOWER(email) = LOWER(?)`,
          [partner.email]
        );
      }
    }

    const refreshedForDays = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [partner.id]);
    await extendGoldPartnerSubscription(env, refreshedForDays.row || partner, 90);
    await markNextReferralsRewarded(env, partner.id);

    if (grantMonths) {
      rewards += 1;
      const refreshed = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [partner.id]);
      try {
        await sendGoldPartnerRewardEmail(env, {
          partner: refreshed.row || partner,
          freeMonthsEarned: refreshed.row ? refreshed.row.free_months_earned : Number(partner.free_months_earned || 0) + 3
        });
      } catch {
        // Reward is stored even if mail is delayed.
      }
    }
  }

  const latest = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [referrer.id]);
  return {
    rewarded: rewards > 0,
    rewards,
    gold_partner: latest.row ? Number(latest.row.gold_partner || 0) === 1 : false,
    free_months_earned: latest.row ? latest.row.free_months_earned : referrer.free_months_earned,
    subscription_free_until: latest.row ? latest.row.subscription_free_until : referrer.subscription_free_until
  };
}

function reminderEventId(partnerId) {
  return `rovgo:partner-pro-reminder:${partnerId}`;
}

export async function maybeSendPartnerProReminder(env, partner) {
  if (!partner || !partner.id) return { ok: false, skipped: true };
  if (PAID_TIERS.has(String(partner.tier || '').toLowerCase()) && partner.status === 'active' && partner.stripe_customer_id) {
    return { ok: false, skipped: true, reason: 'already subscribed' };
  }

  const accepted = await safeFirst(
    env,
    `SELECT COUNT(*) AS total FROM matches WHERE partner_id = ? AND status = 'accepted'`,
    [partner.id]
  );
  const total = accepted.row ? Number(accepted.row.total) : 0;
  if (total < 1) return { ok: false, skipped: true, reason: 'no completed deal' };

  const already = await findPaymentByEvent(env, reminderEventId(partner.id));
  if (already.ok && already.row) return { ok: true, skipped: true, duplicate: true };

  const amount = 29;
  const recorded = await insertPayment(env, {
    stripe_event_id: reminderEventId(partner.id),
    partner_id: partner.id,
    amount_chf: 0,
    currency: 'CHF',
    tier: 'partner-pro-reminder',
    status: 'reminder_sent'
  });
  if (!recorded.ok) return { ok: false, skipped: true };

  try {
    await sendPartnerProReminderEmail(env, {
      partner,
      paymentLink: paymentLinkForAmount(amount),
      amountChf: amount
    });
  } catch {
    // Tracking row prevents a second send even if Brevo is down after insert.
  }
  return { ok: true, sent: true };
}

function extractCheckoutDetails(object) {
  const metadata = object && object.metadata && typeof object.metadata === 'object' ? object.metadata : {};
  const details = object && object.customer_details && typeof object.customer_details === 'object'
    ? object.customer_details
    : {};
  const email = sanitizeLimited(
    (metadata.rovgo_kind === 'subscription' && metadata.email) ||
      details.email || object.customer_email || object.receipt_email || metadata.email,
    254,
    ''
  ).toLowerCase();
  const name = sanitizeLimited(details.name || object.customer_name || metadata.name || metadata.company_name, 160, '');
  const amount = amountToChf(
    object.amount_total != null ? object.amount_total : object.amount_paid,
    object.currency
  );
  const referredBy = looksLikeReferralCode(
    metadata.referred_by || metadata.referral_code || object.client_reference_id
  );
  return {
    email,
    name,
    company_name: sanitizeLimited(metadata.company_name || name, 160, ''),
    phone: sanitizeLimited(details.phone || metadata.phone, 32, ''),
    sector: sanitizeLimited(metadata.sector, 80, ''),
    postal_code: sanitizeLimited(metadata.postal_code || metadata.plz, 16, ''),
    city: sanitizeLimited(metadata.city, 80, ''),
    country: sanitizeLimited(metadata.country || (details.address && details.address.country), 8, 'CH'),
    referred_by: referredBy,
    stripe_customer_id: sanitizeLimited(object.customer, 80, ''),
    session_id: sanitizeLimited(object.id, 120, ''),
    amount_chf: amount,
    currency: asTrimmedString(object.currency).toUpperCase() || 'CHF',
    subscription_plan_id: sanitizeLimited(metadata.subscription_plan_id, 80, ''),
    subscription_plan: sanitizeLimited(metadata.subscription_plan, 16, 'basic'),
    subscription_interval: metadata.subscription_interval === 'yearly' ? 'yearly' : 'monthly',
    account_type: sanitizeLimited(metadata.account_type, 16, 'business'),
    payment_method: paymentMethodFromSession(object),
    source_platform: sourcePlatformFrom(object, metadata)
  };
}

function invoiceMetadata(object) {
  const legacySubscriptionMetadata = object
    && object.subscription_details
    && object.subscription_details.metadata
    && typeof object.subscription_details.metadata === 'object'
    ? object.subscription_details.metadata
    : {};
  const subscriptionMetadata = object
    && object.parent
    && object.parent.subscription_details
    && object.parent.subscription_details.metadata
    && typeof object.parent.subscription_details.metadata === 'object'
    ? object.parent.subscription_details.metadata
    : {};
  return {
    ...legacySubscriptionMetadata,
    ...subscriptionMetadata,
    ...(object && object.metadata && typeof object.metadata === 'object' ? object.metadata : {})
  };
}

function extractInvoiceDetails(object) {
  const metadata = invoiceMetadata(object);
  const email = sanitizeLimited(
    (metadata.rovgo_kind === 'subscription' && metadata.email) || object.customer_email || metadata.email,
    254,
    ''
  ).toLowerCase();
  const name = sanitizeLimited(object.customer_name || metadata.name, 160, '');
  const amount = amountToChf(object.amount_paid != null ? object.amount_paid : object.amount_due, object.currency);
  return {
    email,
    name,
    company_name: sanitizeLimited(metadata.company_name || name, 160, ''),
    phone: sanitizeLimited(metadata.phone, 32, ''),
    sector: sanitizeLimited(metadata.sector, 80, ''),
    postal_code: sanitizeLimited(metadata.postal_code, 16, ''),
    city: sanitizeLimited(metadata.city, 80, ''),
    country: sanitizeLimited(metadata.country, 8, 'CH'),
    referred_by: looksLikeReferralCode(metadata.referred_by || metadata.referral_code),
    stripe_customer_id: sanitizeLimited(object.customer, 80, ''),
    session_id: sanitizeLimited(object.id, 120, ''),
    amount_chf: amount,
    currency: asTrimmedString(object.currency).toUpperCase() || 'CHF',
    subscription_plan_id: sanitizeLimited(metadata.subscription_plan_id, 80, ''),
    subscription_plan: sanitizeLimited(metadata.subscription_plan, 16, 'basic'),
    subscription_interval: metadata.subscription_interval === 'yearly' ? 'yearly' : 'monthly',
    account_type: sanitizeLimited(metadata.account_type, 16, 'business'),
    payment_method: 'Stripe',
    source_platform: sourcePlatformFrom(object, metadata)
  };
}

async function handlePaidEvent(env, event, details) {
  const existingEvent = await findPaymentByEvent(env, event.id);
  if (existingEvent.ok && existingEvent.row) {
    return { ok: true, duplicate: true };
  }

  const priorSession = await findSuccessfulSessionPayment(env, details.session_id);
  const isRegionalSubscription = Boolean(details.subscription_plan_id)
    && Object.values(SERVICE_COUNTRY_TIERS)
      .some((tier) => tier.id === details.subscription_plan_id);
  const tierInfo = isRegionalSubscription
    ? {
      tier: 'partner-pro',
      amount: details.amount_chf,
      currency: details.currency || 'CHF',
      label: `${details.amount_chf} ${details.currency || 'CHF'} / ${details.subscription_interval === 'yearly' ? 'Jahr' : 'Monat'}`
    }
    : await tierFromAmountForEnv(env, details.amount_chf);
  const activated = await upsertActivePartner(env, {
    ...details,
    amount_chf: tierInfo.amount,
    tier: tierInfo.tier
  });

  if (!activated.ok || !activated.partner) {
    return { ok: false, status: 500, error: 'partner activation failed' };
  }
  const partner = activated.ok ? activated.partner : null;
  const inserted = await insertPayment(env, {
    stripe_event_id: event.id,
    stripe_session_id: details.session_id,
    partner_id: partner ? partner.id : null,
    amount_chf: tierInfo.amount,
    currency: details.currency || 'CHF',
    tier: tierInfo.tier,
    status: 'paid',
    source_platform: details.source_platform || 'rovgo'
  });
  if (!inserted.ok) {
    const raced = await findPaymentByEvent(env, event.id);
    if (raced.ok && raced.row) return { ok: true, duplicate: true };
    return { ok: false, status: 500, error: 'payment could not be recorded' };
  }

  const alreadyFulfilled = Boolean(priorSession.ok && priorSession.row);
  if (!alreadyFulfilled && partner) {
    const paymentRow = await findPaymentByEvent(env, event.id);
    const invoice = {
      invoice_number: invoiceNumber(event.id, paymentRow.row && paymentRow.row.id),
      date: new Date().toISOString().slice(0, 10),
      tier_label: tierInfo.label,
      amount_chf: tierInfo.amount,
      currency: details.currency || 'CHF',
      payment_method: details.payment_method || 'Stripe'
    };
    try {
      await sendSwissInvoiceEmail(env, { partner, invoice });
    } catch {
      // Activation is stored even if mail is delayed.
    }
    try {
      await notifyActivatedPartnerIndexNow(partner, env);
    } catch {
      // IndexNow is best-effort.
    }
    try {
      const matching = await import('./matching-standard.js');
      await matching.completePendingDealsForPartner(env, partner);
    } catch {
      // Deal completion after payment must never undo activation.
    }
    try {
      await activateReferral(env, partner);
    } catch {
      // Referral reward can retry on a later paid event if needed.
    }
    try {
      await lockPriceForAccount(env, {
        country: details.country || partner.country || 'CH',
        email: details.email || partner.email
      });
    } catch {
      // Price lock must never undo partner activation.
    }
    try {
      const provider = details.email
        ? await safeFirst(env, `SELECT id FROM providers WHERE LOWER(email) = LOWER(?) LIMIT 1`, [details.email])
        : { row: null };
      await upsertSubscription(env, {
        partner_id: partner.id,
        provider_id: provider.row ? provider.row.id : null,
        email: details.email || partner.email,
        stripe_customer_id: details.stripe_customer_id,
        stripe_session_id: details.session_id,
        tier: tierInfo.tier,
        status: 'active',
        amount_chf: tierInfo.amount,
        source_platform: details.source_platform || 'rovgo'
      });
    } catch {
      // Subscription bookkeeping must never undo partner activation.
    }
  }

  return {
    ok: true,
    duplicate: false,
    activated: Boolean(partner),
    partner_id: partner ? partner.id : null
  };
}

async function handleExpiredCheckout(env, event, session) {
  const existingEvent = await findPaymentByEvent(env, event.id);
  if (existingEvent.ok && existingEvent.row) {
    return { ok: true, duplicate: true };
  }

  const details = extractCheckoutDetails(session);
  const isRegionalSubscription = Boolean(details.subscription_plan_id)
    && Object.values(SERVICE_COUNTRY_TIERS)
      .some((tier) => tier.id === details.subscription_plan_id);
  const tierInfo = isRegionalSubscription
    ? {
      tier: 'partner-pro',
      amount: details.amount_chf,
      currency: details.currency || 'CHF',
      label: `${details.amount_chf} ${details.currency || 'CHF'} / ${details.subscription_interval === 'yearly' ? 'Jahr' : 'Monat'}`
    }
    : await tierFromAmountForEnv(env, details.amount_chf);
  await insertPayment(env, {
    stripe_event_id: event.id,
    stripe_session_id: details.session_id,
    partner_id: null,
    amount_chf: tierInfo.amount,
    currency: tierInfo.currency || details.currency || 'CHF',
    tier: tierInfo.tier,
    status: 'expired',
    source_platform: details.source_platform || 'rovgo'
  });

  if (details.email && !isRegionalSubscription) {
    try {
      await sendCheckoutReminderEmail(env, {
        email: details.email,
        name: details.name,
        amountChf: tierInfo.amount,
        paymentLink: paymentLinkForAmount(tierInfo.amount),
        iban: SWISS_QR_BILL.iban,
        creditor: SWISS_QR_BILL.creditor
      });
    } catch {
      // Event is recorded so the reminder is not retried as a new send storm.
    }
  }

  return { ok: true, duplicate: false, reminded: Boolean(details.email) };
}

export async function processStripeEvent(env, event) {
  const schema = await ensureSchemaForEnv(env);
  if (!hasDb(env) || !schema.ok) {
    return { ok: false, status: 503, error: 'D1 is not available' };
  }

  const existing = await findPaymentByEvent(env, event.id);
  if (existing.ok && existing.row) {
    return { ok: true, duplicate: true };
  }

  const type = asTrimmedString(event.type);
  const object = event && event.data && event.data.object ? event.data.object : {};

  if (type === 'checkout.session.completed' || type === 'invoice.paid') {
    const metadata = type === 'invoice.paid'
      ? invoiceMetadata(object)
      : (object && object.metadata && typeof object.metadata === 'object' ? object.metadata : {});
    if (type === 'checkout.session.completed' && metadata.rovgo_kind === 'lead_unlock') {
      const handled = await completeLeadUnlock(env, object, event.id);
      if (handled.ok) {
        await insertPayment(env, {
          stripe_event_id: event.id,
          stripe_session_id: sanitizeLimited(object.id, 120, ''),
          partner_id: Number(metadata.partner_id) || null,
          amount_chf: Number(object.amount_total) / 100,
          currency: asTrimmedString(object.currency).toUpperCase() || 'CHF',
          tier: 'lead_unlock',
          status: 'paid',
          source_platform: 'rovgo'
        });
      }
      return handled;
    }
    if (metadata.rovgo_kind === 'vip_499') {
      if (type === 'checkout.session.completed') return { ok: true, awaiting_invoice: true };
      return completeVip499Invoice(env, object, event.id);
    }
    if (metadata.rovgo_kind === 'subscription') {
      if (type === 'checkout.session.completed') {
        return { ok: true, ignored: true, awaiting_invoice: true };
      }
      const expected = Number(metadata.subscription_amount_minor);
      const expectedCurrency = asTrimmedString(metadata.subscription_currency).toUpperCase();
      const knownPlan = Object.values(SERVICE_COUNTRY_TIERS)
        .some((tier) => tier.id === metadata.subscription_plan_id);
      const planName = asTrimmedString(metadata.subscription_plan || 'basic');
      const configured = ['basic', 'pro'].includes(planName)
        ? subscriptionPriceForCountry(
          metadata.country || 'CH',
          metadata.account_type || 'business',
          metadata.subscription_interval || 'monthly',
          planName
        )
        : null;
      if (!knownPlan || !configured ||
          configured.tier_id !== metadata.subscription_plan_id ||
          Math.round(configured.amount * 100) !== expected ||
          configured.currency !== expectedCurrency ||
          !Number.isInteger(expected) || expected <= 0 ||
          object.status !== 'paid' || object.amount_paid !== expected ||
          asTrimmedString(object.currency).toUpperCase() !== expectedCurrency) {
        return { ok: false, status: 400, error: 'subscription invoice does not match checkout' };
      }
    }
    if (
      type === 'checkout.session.completed'
      && asTrimmedString(metadata.rovgo_kind) === 'commission'
    ) {
      const commission = await import('./commission.js');
      const handled = await commission.applyCommissionSession(env, object, event.id);
      await insertPayment(env, {
        stripe_event_id: event.id,
        stripe_session_id: sanitizeLimited(object.id, 120, ''),
        amount_chf: object.amount_total != null ? Number(object.amount_total) / 100 : null,
        currency: asTrimmedString(object.currency).toUpperCase() || 'CHF',
        tier: 'commission',
        status: handled.refunded ? 'refunded' : handled.refund_pending ? 'refund_pending' : 'commission_paid'
      });
      return handled.ok === false ? handled : { ok: true, commission: true, ...handled };
    }
    const details = type === 'invoice.paid' ? extractInvoiceDetails(object) : extractCheckoutDetails(object);
    return handlePaidEvent(env, event, details);
  }

  if (type === 'checkout.session.expired') {
    const metadata = object && object.metadata && typeof object.metadata === 'object' ? object.metadata : {};
    if (metadata.rovgo_kind === 'lead_unlock') return expireLeadUnlock(env, object.id);
    if (metadata.rovgo_kind === 'vip_499') return expireVipCheckout(env, object.id);
    return handleExpiredCheckout(env, event, object);
  }
  if (type === 'customer.subscription.deleted' &&
      object && object.metadata && object.metadata.rovgo_kind === 'vip_499') {
    return releaseVip499Subscription(env, object);
  }

  await insertPayment(env, {
    stripe_event_id: event.id,
    stripe_session_id: sanitizeLimited(object.id, 120, ''),
    amount_chf: null,
    currency: 'CHF',
    tier: '',
    status: 'ignored'
  });
  return { ok: true, ignored: true, type };
}

export { STRIPE_TOLERANCE_SECONDS };
