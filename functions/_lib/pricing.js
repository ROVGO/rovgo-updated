import { safeAll, safeFirst, safeRun } from './db.js';
import { asTrimmedString } from './platform.js';

export const DEFAULT_TIER_PRICES = {
  tier1: 29,
  tier2: 14,
  tier3: 7
};

export const DEFAULT_CURRENCY = 'CHF';

export const FOUNDER_OFFER = {
  enabled: false,
  free_months: 3,
  free_days: 90,
  total_spots: 199,
  business_spots: 100,
  private_spots: 99,
  commission_percent: 0,
  auto_renew: false,
  require_credit_card: false
};

export const SERVICE_COUNTRY_TIERS = {
  TIER_1_CH: {
    id: 'TIER_1_CH',
    currency: 'CHF',
    countries: ['CH', 'LI', 'NO', 'LU'],
    private: { monthly: 14.90, yearly: 99.00 },
    business: { monthly: 29.00, yearly: 249.00 }
  },
  TIER_2_EU_GULF_US: {
    id: 'TIER_2_EU_GULF_US',
    currency: 'EUR',
    countries: ['DE', 'FR', 'AT', 'IT', 'NL', 'BE', 'ES', 'PT', 'SE', 'DK', 'FI', 'IE', 'GB', 'US', 'CA', 'AU', 'AE', 'SA', 'QA', 'KW'],
    private: { monthly: 7.90, yearly: 59.00 },
    business: { monthly: 14.90, yearly: 129.00 }
  },
  TIER_3_EMERGING: {
    id: 'TIER_3_EMERGING',
    currency: 'USD',
    countries: ['TR', 'PL', 'RO', 'BG', 'HR', 'GR', 'BR', 'MX', 'AR', 'CL', 'CO', 'JO', 'LB', 'MA', 'DZ', 'TN', 'MY', 'TH'],
    private: { monthly: 3.90, yearly: 29.00 },
    business: { monthly: 7.90, yearly: 69.00 }
  },
  TIER_4_DEVELOPING_DEFAULT: {
    id: 'TIER_4_DEVELOPING_DEFAULT',
    currency: 'USD',
    countries: ['DEFAULT'],
    private: { monthly: 1.90, yearly: 15.00 },
    business: { monthly: 3.90, yearly: 35.00 },
    recommendYearly: true
  }
};

export const BUSINESS_PLAN_PRICES = {
  TIER_1_CH: { currency: 'CHF', basic: 29, pro: 149, vip: 499 },
  TIER_2_EU_GULF_US: { currency: 'EUR', basic: 14.90, pro: 74.50, vip: 249.50 },
  TIER_3_EMERGING: { currency: 'USD', basic: 7.90, pro: 39.50, vip: 129 },
  TIER_4_DEVELOPING_DEFAULT: { currency: 'USD', basic: 3.90, pro: 19.50, vip: 69 }
};

export const GEO_TIER1 = [
  'CH', 'LI', 'US', 'NO', 'LU', 'SG', 'DK', 'IS', 'IE', 'AU', 'CA', 'GB',
  'DE', 'AT', 'FR', 'NL', 'BE', 'SE', 'FI', 'NZ', 'AE', 'QA', 'JP', 'IL',
  'MC', 'AD', 'SM'
];

export const GEO_TIER2 = [
  'IT', 'ES', 'PT', 'PL', 'CZ', 'GR', 'TR', 'SA', 'KW', 'BH', 'OM', 'MX',
  'BR', 'CL', 'UY', 'CR', 'PA', 'KR', 'TW', 'HK', 'CN', 'MY', 'TH', 'ZA',
  'HR', 'HU', 'RO', 'BG', 'SK', 'SI', 'EE', 'LV', 'LT', 'CY', 'MT', 'RS',
  'AL', 'BA', 'ME', 'MK', 'XK'
];

const TIER1_SET = new Set(GEO_TIER1);
const TIER2_SET = new Set(GEO_TIER2);

function parsePrice(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 10000) return fallback;
  return Math.round(numeric * 100) / 100;
}

function envPrice(env, key, fallback) {
  if (!env || env[key] == null || env[key] === '') return fallback;
  return parsePrice(env[key], fallback);
}

export function normalizeCountryIso(value) {
  let iso = asTrimmedString(value).toUpperCase();
  if (iso === 'UK') iso = 'GB';
  return iso || 'CH';
}

export function subscriptionPriceForCountry(country, accountType = 'business', interval = 'monthly', plan = 'basic') {
  const iso = normalizeCountryIso(country);
  const serviceTier = Object.values(SERVICE_COUNTRY_TIERS).find((tier) => (
    tier.countries.includes(iso)
  )) || SERVICE_COUNTRY_TIERS.TIER_4_DEVELOPING_DEFAULT;
  const account = accountType === 'private' ? 'private' : 'business';
  const billingInterval = interval === 'yearly' ? 'yearly' : 'monthly';
  const normalizedPlan = ['pro', 'vip'].includes(plan) ? plan : 'basic';
  const businessPlan = BUSINESS_PLAN_PRICES[serviceTier.id];
  return {
    tier_id: serviceTier.id,
    country: iso,
    account_type: account,
    interval: billingInterval,
    amount: account === 'business' && billingInterval === 'monthly'
      ? businessPlan[normalizedPlan]
      : serviceTier[account][billingInterval],
    currency: account === 'business' && billingInterval === 'monthly' ? businessPlan.currency : serviceTier.currency,
    plan: normalizedPlan
  };
}

export async function providerSubscriptionPrice(env, country, interval = 'monthly', accountType = 'business', plan = 'basic') {
  const pricing = subscriptionPriceForCountry(country, accountType, interval, plan);
  if (pricing.account_type !== 'business' || pricing.tier_id !== 'TIER_1_CH' ||
      pricing.interval !== 'monthly' || pricing.plan !== 'basic') return pricing;
  const config = await readPricingConfig(env);
  return { ...pricing, amount: config.prices.tier1 };
}

export function vipPriceForCountry(country) {
  const pricing = subscriptionPriceForCountry(country, 'business', 'monthly', 'basic');
  return {
    country: pricing.country,
    currency: BUSINESS_PLAN_PRICES[pricing.tier_id].currency,
    amount: BUSINESS_PLAN_PRICES[pricing.tier_id].vip
  };
}

export function tierKeyForCountry(country) {
  const iso = normalizeCountryIso(country);
  if (TIER1_SET.has(iso)) return 'tier1';
  if (TIER2_SET.has(iso)) return 'tier2';
  return 'tier3';
}

export function paidTierId(tierKey, price) {
  if (tierKey === 'tier2') return `tier2_${price}chf`;
  if (tierKey === 'tier3') return `tier3_${price}chf`;
  return `tier1_${price}chf`;
}

async function readDbPrices(env) {
  const listed = await safeAll(env, `SELECT tier, price_chf, currency FROM pricing_config`);
  if (!listed.ok || !listed.rows.length) return null;
  const prices = { ...DEFAULT_TIER_PRICES };
  let currency = DEFAULT_CURRENCY;
  for (const row of listed.rows) {
    const tier = asTrimmedString(row.tier).toLowerCase();
    if (tier === 'tier1' || tier === 'tier2' || tier === 'tier3') {
      prices[tier] = parsePrice(row.price_chf, prices[tier]);
    }
    if (row.currency) currency = asTrimmedString(row.currency).toUpperCase() || currency;
  }
  return { prices, currency, source: 'd1' };
}

export async function readPricingConfig(env = {}) {
  const db = await readDbPrices(env);
  const prices = {
    tier1: envPrice(env, 'PRICE_TIER_1_CHF', db ? db.prices.tier1 : DEFAULT_TIER_PRICES.tier1),
    tier2: envPrice(env, 'PRICE_TIER_2_CHF', db ? db.prices.tier2 : DEFAULT_TIER_PRICES.tier2),
    tier3: envPrice(env, 'PRICE_TIER_3_CHF', db ? db.prices.tier3 : DEFAULT_TIER_PRICES.tier3)
  };

  // Environment variables override D1 when set, so operators can change list
  // prices without rewriting existing locked_price values.
  if (env && (env.PRICE_TIER_1_CHF || env.PRICE_TIER_2_CHF || env.PRICE_TIER_3_CHF)) {
    return {
      currency: DEFAULT_CURRENCY,
      prices,
      source: db ? 'env+d1' : 'env',
      tiers: publicTiers(prices)
    };
  }

  if (db) {
    return {
      currency: db.currency || DEFAULT_CURRENCY,
      prices: db.prices,
      source: 'd1',
      tiers: publicTiers(db.prices)
    };
  }

  return {
    currency: DEFAULT_CURRENCY,
    prices: { ...DEFAULT_TIER_PRICES },
    source: 'default',
    tiers: publicTiers(DEFAULT_TIER_PRICES)
  };
}

function publicTiers(prices) {
  return [
    { id: 'tier1', key: 'tier1_29chf', price_chf: prices.tier1, label: 'Tier 1' },
    { id: 'tier2', key: 'tier2_14chf', price_chf: prices.tier2, label: 'Tier 2' },
    { id: 'tier3', key: 'tier3_7chf', price_chf: prices.tier3, label: 'Tier 3' }
  ];
}

export async function priceForCountry(env, country) {
  const config = await readPricingConfig(env);
  const tier = tierKeyForCountry(country);
  return {
    tier,
    tier_id: paidTierId(tier, config.prices[tier]),
    price_chf: config.prices[tier],
    currency: config.currency,
    country: normalizeCountryIso(country)
  };
}

export async function lockPriceForAccount(env, { country, email } = {}) {
  const locked = await priceForCountry(env, country || 'CH');
  const address = asTrimmedString(email).toLowerCase();
  if (address) {
    await safeRun(
      env,
      `UPDATE providers
       SET locked_price = COALESCE(locked_price, ?),
           locked_currency = COALESCE(NULLIF(locked_currency, ''), ?),
           updated_at = datetime('now')
       WHERE LOWER(email) = LOWER(?)`,
      [locked.price_chf, locked.currency, address]
    );
    await safeRun(
      env,
      `UPDATE partners
       SET locked_price = COALESCE(locked_price, ?),
           locked_currency = COALESCE(NULLIF(locked_currency, ''), ?),
           updated_at = datetime('now')
       WHERE LOWER(email) = LOWER(?)`,
      [locked.price_chf, locked.currency, address]
    );
  }
  return locked;
}

export async function ensureLockedPrice(env, row) {
  if (!row) return null;
  if (row.locked_price != null && Number(row.locked_price) > 0) {
    return {
      price_chf: Number(row.locked_price),
      currency: asTrimmedString(row.locked_currency) || DEFAULT_CURRENCY
    };
  }
  return lockPriceForAccount(env, { country: row.country, email: row.email });
}

export function amountMatchesConfiguredPrice(amountChf, prices) {
  const amount = Number(amountChf);
  if (!Number.isFinite(amount)) return null;
  if (amount === Number(prices.tier2)) return { tier: 'tier2', amount: prices.tier2 };
  if (amount === Number(prices.tier3)) return { tier: 'tier3', amount: prices.tier3 };
  if (amount === Number(prices.tier1)) return { tier: 'tier1', amount: prices.tier1 };
  return null;
}

export async function upsertPricingConfig(env, prices, currency = DEFAULT_CURRENCY) {
  const next = {
    tier1: parsePrice(prices.tier1, DEFAULT_TIER_PRICES.tier1),
    tier2: parsePrice(prices.tier2, DEFAULT_TIER_PRICES.tier2),
    tier3: parsePrice(prices.tier3, DEFAULT_TIER_PRICES.tier3)
  };
  for (const tier of ['tier1', 'tier2', 'tier3']) {
    await safeRun(
      env,
      `INSERT INTO pricing_config (tier, price_chf, currency, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(tier) DO UPDATE SET price_chf = excluded.price_chf, currency = excluded.currency, updated_at = datetime('now')`,
      [tier, next[tier], currency]
    );
  }
  return readPricingConfig(env);
}

export async function currentTierPrice(env, tierKey) {
  const config = await readPricingConfig(env);
  const key = tierKey === 'tier2' || tierKey === 'tier3' ? tierKey : 'tier1';
  const row = await safeFirst(env, `SELECT price_chf FROM pricing_config WHERE tier = ? LIMIT 1`, [key]);
  if (row.ok && row.row) return parsePrice(row.row.price_chf, config.prices[key]);
  return config.prices[key];
}
