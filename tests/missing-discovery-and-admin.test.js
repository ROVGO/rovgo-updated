import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { ensureSchema } from '../functions/_lib/db.js';
import { allLocalLandingPaths } from '../functions/_lib/local-pages.js';
import { LANGUAGES, SECTORS } from '../functions/_lib/platform.js';
import { DEFAULT_CURRENCY, DEFAULT_TIER_PRICES, FOUNDER_OFFER, SERVICE_COUNTRY_TIERS } from '../functions/_lib/pricing.js';
import { onRequestGet as dashboardGet } from '../functions/admin/dashboard.js';
import {
  onRequestGet as statsGet,
  onRequestOptions as statsOptions
} from '../functions/.well-known/rovgo-stats.json.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STATS_CACHE = 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600';
const FORBIDDEN_STATS_KEYS = [
  'email',
  'emails',
  'phone',
  'phones',
  'name',
  'names',
  'ip',
  'ip_address',
  'outreach_leads',
  'pending',
  'pending_applications',
  'revenue_chf',
  'revenue',
  'admin',
  'internal_id'
];

function collectKeys(value, keys = []) {
  if (!value || typeof value !== 'object') return keys;
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys);
    return keys;
  }
  for (const [key, nested] of Object.entries(value)) {
    keys.push(key);
    collectKeys(nested, keys);
  }
  return keys;
}

describe('admin dashboard IndexNow button', () => {
  it('adds IndexNow controls that call the existing endpoint with textContent', async () => {
    const response = await dashboardGet();
    const html = await response.text();

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.match(html, /id="indexNowBtn"[^>]*>IndexNow senden</);
    assert.match(html, /id="indexNowDryBtn"[^>]*>IndexNow prüfen \(Dry Run\)</);
    assert.match(html, /Aktualisieren/);
    assert.match(html, /Export D1 Backup \(JSON\)/);
    assert.match(html, /Abmelden/);
    assert.match(html, /fetch\("\/api\/v1\/seo\/index-now"/);
    assert.match(html, /Authorization: "Bearer " \+ readKey\(\)/);
    assert.match(html, /node\.textContent/);
    assert.match(html, /setIndexNowBusy\(true\)/);
    assert.equal(html.includes('innerHTML'), false);
    assert.equal(html.includes('?key='), false);
  });
});

describe('robots.txt sitemap-local listing', () => {
  it('keeps root and public robots.txt byte-identical and lists all three sitemaps', () => {
    const root = readFileSync(join(ROOT, 'robots.txt'));
    const published = readFileSync(join(ROOT, 'public/robots.txt'));
    assert.equal(Buffer.compare(root, published), 0);

    const text = root.toString('utf8');
    assert.match(text, /^Sitemap: https:\/\/rovgo\.ch\/sitemap\.xml$/m);
    assert.match(text, /^Sitemap: https:\/\/rovgo\.ch\/sitemap-cities\.xml$/m);
    assert.match(text, /^Sitemap: https:\/\/rovgo\.ch\/sitemap-local\.xml$/m);
    assert.equal((text.match(/^Sitemap:/gm) || []).length, 3);
  });
});

describe('/.well-known/rovgo-stats.json', () => {
  it('returns public catalog JSON with _lib counts and no D1', async () => {
    const response = await statsGet({ env: {} });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/json; charset=utf-8');
    assert.equal(response.headers.get('Cache-Control'), STATS_CACHE);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(body.currency, DEFAULT_CURRENCY);
    assert.equal(body.commission_rate, 0);
    assert.equal(body.sectors_count, SECTORS.length);
    assert.equal(body.languages_count, LANGUAGES.length);
    assert.equal(body.local_seo_pages_count, allLocalLandingPaths().length);
    assert.equal(body.pricing_chf.tier1, DEFAULT_TIER_PRICES.tier1);
    assert.equal(body.pricing_chf.tier2, DEFAULT_TIER_PRICES.tier2);
    assert.equal(body.pricing_chf.tier3, DEFAULT_TIER_PRICES.tier3);
    assert.equal(body.founder_offer.free_months, FOUNDER_OFFER.free_months);
    assert.equal(body.founder_offer.total_spots, 199);
    assert.equal(body.founder_offer.business_spots, 100);
    assert.equal(body.founder_offer.private_spots, 99);
    assert.equal(body.service_country_tiers.TIER_1_CH.private.monthly, SERVICE_COUNTRY_TIERS.TIER_1_CH.private.monthly);
    assert.equal(body.service_country_tiers.TIER_1_CH.business.monthly, SERVICE_COUNTRY_TIERS.TIER_1_CH.business.monthly);
    assert.equal(body.service_country_tiers.TIER_4_DEVELOPING_DEFAULT.business.monthly, 3.90);
    assert.equal(body.discovery.llms_txt, 'https://rovgo.ch/llms.txt');
    assert.equal(body.discovery.llms_full_txt, 'https://rovgo.ch/llms-full.txt');
    assert.equal(body.discovery.mcp_json, 'https://rovgo.ch/.well-known/mcp.json');
    assert.equal(body.discovery.mcp, 'https://rovgo.ch/mcp');
    assert.equal(body.discovery.sitemap, 'https://rovgo.ch/sitemap.xml');
    assert.equal(body.discovery.sitemap_local, 'https://rovgo.ch/sitemap-local.xml');
    assert.match(body.updated_at, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal('active_partners_count' in body, false);
    assert.equal('avg_rating' in body, false);

    const keys = collectKeys(body).map((key) => key.toLowerCase());
    for (const forbidden of FORBIDDEN_STATS_KEYS) {
      assert.equal(keys.includes(forbidden), false, `unexpected key ${forbidden}`);
    }
    const serialized = JSON.stringify(body);
    assert.equal(serialized.includes('@'), false);
    assert.equal(/revenue|outreach|pending/i.test(serialized), false);
  });

  it('adds anonymized aggregate counts from D1 and avg_rating only when reviews exist', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await env.DB.prepare(
      `INSERT INTO partners (slug, company_name, email, sector, status)
       VALUES ('aktiv-ag', 'Aktiv AG', 'partner@example.ch', 'F', 'active')`
    ).run();
    await env.DB.prepare(
      `INSERT INTO partners (slug, company_name, email, sector, status)
       VALUES ('wartend-ag', 'Wartend AG', 'pending@example.ch', 'O', 'pending')`
    ).run();
    await env.DB.prepare(
      `INSERT INTO requests (customer_name, customer_email, category, city, description, status)
       VALUES ('Kunde', 'kunde@example.ch', 'handwerk', 'Bern', 'Reparatur', 'accepted')`
    ).run();
    const partnerRow = await env.DB.prepare(`SELECT id FROM partners WHERE slug = 'aktiv-ag'`).first();
    const requestRow = await env.DB.prepare(`SELECT id FROM requests WHERE customer_email = 'kunde@example.ch'`).first();
    await env.DB.prepare(
      `INSERT INTO matches (request_id, partner_id, token_hash, status)
       VALUES (?, ?, 'stats-match', 'accepted')`
    ).bind(requestRow.id, partnerRow.id).run();

    const emptyReviews = await statsGet({ env });
    const emptyBody = await emptyReviews.json();
    assert.equal(emptyReviews.status, 200);
    assert.equal(emptyBody.active_partners_count, 1);
    assert.equal(emptyBody.completed_jobs_count, 1);
    assert.equal(emptyBody.verified_reviews_count, 0);
    assert.equal('avg_rating' in emptyBody, false);

    await env.DB.prepare(
      `INSERT INTO verified_reviews (order_tracking_id, partner_slug, rating, comment, verified)
       VALUES ('10001', 'aktiv-ag', 5, 'ok', 1)`
    ).run();
    await env.DB.prepare(
      `INSERT INTO verified_reviews (order_tracking_id, partner_slug, rating, comment, verified)
       VALUES ('10002', 'aktiv-ag', 4, 'gut', 1)`
    ).run();

    const rated = await statsGet({ env });
    const ratedBody = await rated.json();
    assert.equal(ratedBody.verified_reviews_count, 2);
    assert.equal(ratedBody.avg_rating, 4.5);
    const serialized = JSON.stringify(ratedBody);
    assert.equal(serialized.includes('partner@example.ch'), false);
    assert.equal(serialized.includes('pending@example.ch'), false);
    assert.equal(serialized.includes('kunde@example.ch'), false);
    assert.equal(serialized.includes('Aktiv AG'), false);
  });

  it('still returns 200 JSON when D1 tables are missing', async () => {
    const env = {
      DB: {
        prepare() {
          throw new Error('no such table: partners');
        }
      }
    };
    const response = await statsGet({ env });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/json; charset=utf-8');
    assert.equal(body.sectors_count, SECTORS.length);
    assert.equal(typeof body.updated_at, 'string');
    assert.equal('revenue_chf' in body, false);
  });

  it('answers OPTIONS with 204 and an empty body', async () => {
    const response = await statsOptions();
    const body = await response.text();
    assert.equal(response.status, 204);
    assert.equal(body, '');
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(response.headers.get('Cache-Control'), STATS_CACHE);
  });
});
