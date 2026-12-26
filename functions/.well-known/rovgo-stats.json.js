import { safeFirst } from '../_lib/db.js';
import { FEATURED_LOCAL_PATHS, allLocalLandingPaths } from '../_lib/local-pages.js';
import { DEFAULT_CURRENCY, DEFAULT_TIER_PRICES, FOUNDER_OFFER, SERVICE_COUNTRY_TIERS } from '../_lib/pricing.js';
import {
  LANGUAGES,
  SECTORS,
  SITE_ORIGIN
} from '../_lib/platform.js';

const STATS_CACHE_CONTROL = 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600';

const STATS_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};

const STATS_JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': STATS_CACHE_CONTROL,
  ...STATS_CORS_HEADERS
};

function catalogFacts() {
  return {
    platform: 'ROVGO.CH',
    url: SITE_ORIGIN,
    currency: DEFAULT_CURRENCY,
    commission_rate: 0,
    sectors_count: SECTORS.length,
    languages_count: LANGUAGES.length,
    local_seo_pages_count: allLocalLandingPaths().length,
    local_sitemap_pages_count: FEATURED_LOCAL_PATHS.length,
    pricing_chf: {
      tier1: DEFAULT_TIER_PRICES.tier1,
      tier2: DEFAULT_TIER_PRICES.tier2,
      tier3: DEFAULT_TIER_PRICES.tier3
    },
    founder_offer: FOUNDER_OFFER,
    service_country_tiers: SERVICE_COUNTRY_TIERS,
    discovery: {
      llms_txt: `${SITE_ORIGIN}/llms.txt`,
      llms_full_txt: `${SITE_ORIGIN}/llms-full.txt`,
      mcp_json: `${SITE_ORIGIN}/.well-known/mcp.json`,
      mcp: `${SITE_ORIGIN}/mcp`,
      sitemap: `${SITE_ORIGIN}/sitemap.xml`,
      sitemap_local: `${SITE_ORIGIN}/sitemap-local.xml`
    }
  };
}

async function countQuery(env, sql) {
  const result = await safeFirst(env, sql);
  if (!result.ok || !result.row) return null;
  const total = Number(result.row.total);
  return Number.isFinite(total) && total >= 0 ? total : null;
}

async function publicAggregates(env) {
  const aggregates = {};
  try {
    const activePartners = await countQuery(
      env,
      `SELECT COUNT(*) AS total FROM partners WHERE status = 'active'`
    );
    if (activePartners != null) aggregates.active_partners_count = activePartners;

    const completedJobs = await countQuery(
      env,
      `SELECT COUNT(*) AS total FROM matches WHERE status = 'accepted'`
    );
    if (completedJobs != null) aggregates.completed_jobs_count = completedJobs;

    const reviewRow = await safeFirst(
      env,
      `SELECT COUNT(*) AS total, AVG(rating) AS avg_rating
       FROM verified_reviews
       WHERE verified = 1`
    );
    if (reviewRow.ok && reviewRow.row) {
      const reviewCount = Number(reviewRow.row.total);
      if (Number.isFinite(reviewCount) && reviewCount >= 0) {
        aggregates.verified_reviews_count = reviewCount;
        if (reviewCount > 0) {
          const rawAverage = Number(reviewRow.row.avg_rating);
          if (Number.isFinite(rawAverage)) {
            aggregates.avg_rating = Math.round(rawAverage * 10) / 10;
          }
        }
      }
    }
  } catch {
    return {};
  }
  return aggregates;
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      ...STATS_CORS_HEADERS,
      'Cache-Control': STATS_CACHE_CONTROL
    }
  });
}

export async function onRequestGet(context) {
  const env = context && context.env ? context.env : {};
  const body = {
    ...catalogFacts(),
    ...(await publicAggregates(env)),
    updated_at: new Date().toISOString()
  };
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: STATS_JSON_HEADERS
  });
}
