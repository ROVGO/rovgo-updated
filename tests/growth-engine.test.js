import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';
import vm from 'node:vm';

import { ensureSchema, resetSchemaCache } from '../functions/_lib/db.js';
import { normalizeRecurrence } from '../functions/_lib/platform.js';
import { persistAndNotify, validateIntake } from '../functions/_lib/intake.js';
import { listVerifiedReviews } from '../functions/_lib/reviews.js';
import { runOwnerWeeklyDigest, runTrialReminder } from '../functions/_lib/cron-jobs.js';
import { onRequestGet as partnerPageGet } from '../functions/p/[slug].js';
import { onRequestGet as badgeGet, onRequest as badgeRequest } from '../functions/api/v1/badge/[slug].js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestGet as reviewsGet, onRequestPost as reviewsPost } from '../functions/api/v1/reviews.js';
import { onRequestGet as referralsGet } from '../functions/api/v1/referrals.js';
import { onRequestPost as registerPost } from '../functions/api/v1/providers/register.js';
import { onRequestPost as requestsPost } from '../functions/api/v1/requests.js';
import { shouldStoreEdgeCache } from '../functions/_lib/edge-cache.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['de', 'en', 'fr', 'it', 'es', 'ar', 'pt', 'tr', 'nl', 'pl', 'ru', 'uk', 'zh', 'ja', 'ko', 'hi', 'sv', 'el', 'sq', 'id'];
const originalFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('api.brevo.com')) {
      return new Response(JSON.stringify({ messageId: 'msg_growth_engine' }), { status: 201 });
    }
    return originalFetch(url, options);
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function read(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

function jsonRequest(url, body) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

function loadI18n() {
  const sandbox = { window: {} };
  vm.runInNewContext(read('i18n.js'), sandbox);
  return sandbox.window.ROVGO_I18N;
}

async function seedPartner(env, overrides = {}) {
  await ensureSchema(env.DB);
  const row = {
    slug: 'mueller-it',
    company_name: 'Mueller IT GmbH',
    contact_name: 'Ada Mueller',
    email: 'ada@mueller-it.example',
    phone: '0790001122',
    sector: 'K',
    postal_code: '3427',
    city: 'Utzenstorf',
    canton: 'BE',
    country: 'CH',
    status: 'active',
    referral_code: 'RVGMUEL1',
    ...overrides
  };
  env.DB.sqlite.prepare(
    `INSERT INTO partners (
      slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
      tier, status, referral_code, subscription_status, subscription_free_until, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'free', ?, ?, 'free', ?, ?)`
  ).run(
    row.slug,
    row.company_name,
    row.contact_name,
    row.email,
    row.phone,
    row.sector,
    row.postal_code,
    row.city,
    row.canton,
    row.country,
    row.status,
    row.referral_code,
    row.subscription_free_until || null,
    row.created_at || new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
  );
  return env.DB.sqlite.prepare(`SELECT * FROM partners WHERE slug = ?`).get(row.slug);
}

describe('recurring service requests', () => {
  it('normalizes once, weekly, and monthly values', () => {
    assert.equal(normalizeRecurrence(''), 'once');
    assert.equal(normalizeRecurrence('einmalig'), 'once');
    assert.equal(normalizeRecurrence('wöchentlich'), 'weekly');
    assert.equal(normalizeRecurrence('weekly'), 'weekly');
    assert.equal(normalizeRecurrence('monatlich'), 'monthly');
    assert.equal(normalizeRecurrence('monthly'), 'monthly');
  });

  it('stores recurrence on the request and returns it in the confirmation payload', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const validation = validateIntake({
      customer_name: 'Lara Beispiel',
      customer_email: 'lara@example.com',
      customer_phone: '0791112233',
      description: 'Wöchentliche Büroreinigung in Utzenstorf',
      sector: 'O',
      postal_code: '3427',
      city: 'Utzenstorf',
      recurrence: 'wöchentlich'
    });
    assert.equal(validation.ok, true);
    assert.equal(validation.record.recurrence, 'weekly');
    const created = await persistAndNotify(env, validation.record);
    assert.equal(created.ok, true);
    assert.equal(created.recurrence, 'weekly');
    const stored = env.DB.sqlite.prepare(`SELECT recurrence, tracking_id FROM requests WHERE tracking_id = ?`).get(created.tracking_id);
    assert.equal(stored.recurrence, 'weekly');
    assert.ok(Number(stored.tracking_id) >= 10001);
  });

  it('requires OTP for POST /api/v1/requests and falls back when the recurrence column is missing', async () => {
    const env = createEnv({
      LEAD_ENCRYPTION_KEY: '22'.repeat(32),
      LEAD_OTP_SECRET: 'test-lead-otp-secret'
    });
    const response = await requestsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/requests', {
        customer_name: 'Nora Recur',
        customer_email: 'nora@example.com',
        description: 'Monatliche Gartenpflege in Bern',
        sector: 'A',
        city: 'Bern',
        postal_code: '3011',
        recurrence: 'monthly'
      }),
      waitUntil() {}
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.status, 'OTP_SENT');
    assert.match(body.challenge_id, /^[a-f0-9]{48}$/);
    assert.equal(env.DB.sqlite.prepare(`SELECT COUNT(*) AS count FROM requests`).get().count, 0);

    const legacy = createEnv();
    legacy.DB.sqlite.exec(`CREATE TABLE requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT,
      category TEXT NOT NULL DEFAULT 'general',
      city TEXT NOT NULL DEFAULT 'Switzerland',
      description TEXT NOT NULL DEFAULT '',
      status TEXT DEFAULT 'open',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    resetSchemaCache(legacy.DB);
    const fallback = await persistAndNotify(legacy, {
      form_type: 'anfrage',
      customer_name: 'Legacy User',
      customer_email: 'legacy@example.com',
      customer_phone: '',
      description: 'Einmalige Anfrage ohne Recurrence-Spalte',
      sector: 'K',
      city: 'Bern',
      country: 'CH',
      language: 'de',
      recurrence: 'once',
      status: 'received'
    });
    assert.equal(fallback.ok, true);
    assert.equal(fallback.recurrence, 'once');
  });

  it('renders a labelled recurrence selector and localizes it in 20 languages', () => {
    const index = read('index.html');
    assert.match(index, /id="recurrenceSelect"/);
    assert.match(index, /data-i18n="recurrenceLabel"/);
    assert.match(index, /value="once"/);
    assert.match(index, /value="weekly"/);
    assert.match(index, /value="monthly"/);
    assert.match(index, /id="mainSearch"/);
    const pack = loadI18n();
    for (const lang of LANGS) {
      assert.ok(pack[lang].recurrenceLabel, lang);
      assert.ok(pack[lang].recurrenceOnce, lang);
      assert.ok(pack[lang].recurrenceWeekly, lang);
      assert.ok(pack[lang].recurrenceMonthly, lang);
    }
    assert.equal(read('i18n.js'), read('public/i18n.js'));
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    assert.equal(read('rovgo-engine.js'), read('public/rovgo-engine.js'));
  });
});

describe('public partner profiles and badge', () => {
  it('serves SEO HTML for a verified partner and 404s unknown slugs', async () => {
    const env = createEnv();
    await seedPartner(env);
    env.DB.sqlite.prepare(
      `INSERT INTO requests (tracking_id, customer_name, customer_email, category, city, description, status)
       VALUES ('10021', 'Kunde', 'kunde@example.com', 'K', 'Utzenstorf', 'IT Support', 'received')`
    ).run();
    env.DB.sqlite.prepare(
      `INSERT INTO reviews (request_number, partner_slug, rating, comment, author_initials, approved)
       VALUES ('10021', 'mueller-it', 5, 'Sehr gut', 'L.B.', 1)`
    ).run();

    const page = await partnerPageGet({
      env,
      params: { slug: 'mueller-it' },
      request: new Request('https://rovgo.ch/p/mueller-it')
    });
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.match(page.headers.get('Content-Type'), /text\/html/);
    assert.match(html, /Mueller IT GmbH/);
    assert.match(html, /Kanton BE/);
    assert.match(html, /NOGA 2025/);
    assert.match(html, /Registriertes Partnerprofil/);
    assert.match(html, /AggregateRating/);
    assert.match(html, /https:\/\/rovgo\.ch\/\?sector=K&amp;country=CH/);
    assert.match(html, /Registriert bei ROVGO/);
    assert.doesNotMatch(html, /verifizierter ROVGO Partner|Verifiziertes Partnerprofil/);
    assert.match(html, /\/api\/v1\/badge\/mueller-it\.svg/);
    assert.match(html, /Koppigenstrasse 13, 3427 Utzenstorf/);
    assert.match(html, /rovgo\.com/);

    const missing = await partnerPageGet({
      env,
      params: { slug: 'unbekannt' },
      request: new Request('https://rovgo.ch/p/unbekannt')
    });
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /Partnerprofil nicht gefunden/);
    assert.equal(read('_redirects').includes('/p/* /index.html'), false);
  });

  it('returns a registered badge for an active business, without caching or verification claims', async () => {
    const env = createEnv();
    await seedPartner(env);
    const response = await badgeGet({
      env,
      params: { slug: 'mueller-it.svg' },
      request: new Request('https://rovgo.ch/api/v1/badge/mueller-it.svg')
    });
    const svg = await response.text();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'image/svg+xml; charset=utf-8');
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('CDN-Cache-Control'), 'no-store');
    assert.match(svg, /Registriert bei ROVGO/);
    assert.doesNotMatch(svg, /verifiziert|verified/i);
    assert.match(svg, /<svg /);

    const request = new Request('https://rovgo.ch/api/v1/badge/mueller-it.svg');
    const decorated = await middleware({ env, request, next: () => badgeGet({
      env, request, params: { slug: 'mueller-it.svg' }
    }) });
    assert.equal(decorated.headers.get('Cache-Control'), 'no-store');
    assert.equal(decorated.headers.get('CDN-Cache-Control'), 'no-store');
  });

  it('fails closed for inactive, missing, non-business and unavailable records', async () => {
    const env = createEnv();
    await seedPartner(env);
    const get = (slug, environment = env, method = 'GET') => badgeRequest({
      env: environment,
      params: { slug: `${slug}.svg` },
      request: new Request(`https://rovgo.ch/api/v1/badge/${slug}.svg`, { method })
    });
    const update = (status, type) => env.DB.sqlite.prepare(
      'UPDATE partners SET status = ?, entity_type = ? WHERE slug = ?'
    ).run(status, type, 'mueller-it');

    for (const [status, type] of [['pending', 'business'], ['inactive', 'business'], ['verified', 'business'], ['active', 'human'], ['active', 'ai_agent'], ['active', 'other']]) {
      update(status, type);
      const response = await get('mueller-it');
      assert.equal(response.status, 404, `${status}/${type}`);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.doesNotMatch(await response.text(), /registriert|verifiziert|verified/i);
    }
    assert.equal((await get('unknown')).status, 404);
    assert.equal((await get('mueller-it', {})).status, 503);
    const request = new Request('https://rovgo.ch/api/v1/badge/mueller-it.svg');
    const unavailable = await middleware({ env: {}, request, next: () => get('mueller-it', {}) });
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get('Cache-Control'), 'no-store');
    assert.equal(unavailable.headers.get('CDN-Cache-Control'), 'no-store');

    update('active', null);
    assert.equal((await get('mueller-it')).status, 404);
    update('active', 'business');
    env.DB.sqlite.prepare("UPDATE partners SET banned = 1 WHERE slug = 'mueller-it'").run();
    assert.equal((await get('mueller-it')).status, 404);
    env.DB.sqlite.prepare("UPDATE partners SET banned = 0, suspended_until = '2999-01-01' WHERE slug = 'mueller-it'").run();
    assert.equal((await get('mueller-it')).status, 404);
    env.DB.sqlite.prepare("UPDATE partners SET suspended_until = NULL WHERE slug = 'mueller-it'").run();
    const head = await get('mueller-it', env, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    update('pending', 'business');
    assert.equal((await get('mueller-it', env, 'HEAD')).status, 404);

    const originalPrepare = env.DB.prepare;
    env.DB.prepare = (sql) => {
      if (sql.includes('FROM partners WHERE LOWER(slug)')) throw new Error('database unavailable');
      return originalPrepare(sql);
    };
    const failed = await get('mueller-it');
    assert.equal(failed.status, 503);
    assert.equal(await failed.text(), '');
    assert.equal(failed.headers.get('Cache-Control'), 'no-store');
  });

  it('checks linked provider records for conflicting status or individual account type', async () => {
    const env = createEnv();
    await seedPartner(env);
    env.DB.sqlite.prepare(
      `INSERT INTO providers (slug, company_name, email, category, city, status, entity_type)
       VALUES ('mueller-it', 'Mueller IT GmbH', 'ada@mueller-it.example', 'K', 'Bern', 'active', 'business')`
    ).run();
    const get = () => badgeGet({
      env, params: { slug: 'mueller-it.svg' },
      request: new Request('https://rovgo.ch/api/v1/badge/mueller-it.svg')
    });
    assert.equal((await get()).status, 200);
    env.DB.sqlite.prepare("UPDATE providers SET status = 'pending'").run();
    assert.equal((await get()).status, 404);
    env.DB.sqlite.prepare("UPDATE providers SET status = 'active', entity_type = 'human'").run();
    assert.equal((await get()).status, 404);
    env.DB.sqlite.prepare("UPDATE providers SET entity_type = 'business'").run();
    env.DB.sqlite.prepare("UPDATE partners SET slug = 'other-slug', entity_type = 'human'").run();
    assert.equal((await get()).status, 404);
    env.DB.sqlite.prepare("UPDATE partners SET entity_type = 'business'").run();
    assert.equal((await get()).status, 200);
  });
});

describe('verified reviews and partner referrals', () => {
  it('lists approved reviews with AggregateRating fields and accepts a sequential request number', async () => {
    const env = createEnv();
    const partner = await seedPartner(env);
    env.DB.sqlite.prepare(
      `INSERT INTO requests (tracking_id, customer_name, customer_email, category, city, description, status)
       VALUES ('10031', 'Kunde', 'kunde2@example.com', 'K', 'Utzenstorf', 'Support', 'received')`
    ).run();

    const created = await reviewsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/reviews', {
        requestNumber: '10031',
        partnerSlug: partner.slug,
        rating: 5,
        comment: 'Puenktlich und klar',
        authorInitials: 'N.R.'
      })
    });
    const createdBody = await created.json();
    assert.equal(created.status, 201);
    assert.equal(createdBody.review.requestNumber, '10031');

    const listed = await reviewsGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/reviews?partner=mueller-it')
    });
    const body = await listed.json();
    assert.equal(listed.status, 200);
    assert.equal(body.reviewCount, 1);
    assert.equal(body.ratingValue, 5);
    assert.equal(body.reviews[0].comment, 'Puenktlich und klar');

    const tooSmall = await reviewsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/reviews', {
        requestNumber: '99',
        partnerSlug: partner.slug,
        rating: 4,
        comment: 'x',
        authorInitials: 'A.B.'
      })
    });
    assert.equal(tooSmall.status, 400);
  });

  it('returns a safe empty review payload when the reviews table is missing', async () => {
    const env = createEnv();
    env.DB.sqlite.exec(`CREATE TABLE partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT,
      company_name TEXT,
      city TEXT,
      sector TEXT
    )`);
    env.DB.sqlite.prepare(`INSERT INTO partners (slug, company_name, city, sector) VALUES ('solo', 'Solo', 'Bern', 'K')`).run();
    const body = await listVerifiedReviews(env, 'solo');
    assert.equal(body.ok, true);
    assert.equal(body.reviewCount, 0);
    assert.equal(body.ratingValue, null);
  });

  it('does not report pending referrals as earned bonus months', async () => {
    const env = createEnv();
    await seedPartner(env);
    const registered = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', {
        company_name: 'Neue Partnerin',
        email: 'neu@example.com',
        phone: '0793334455',
        sector: 'O',
        city: 'Bern',
        postal_code: '3011',
        consent: true,
        referred_by: 'RVGMUEL1'
      })
    });
    const registeredBody = await registered.json();
    assert.equal(registered.status, 201);
    assert.equal(registeredBody.referred, true);

    const stats = await referralsGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/referrals?code=RVGMUEL1')
    });
    const body = await stats.json();
    assert.equal(stats.status, 200);
    assert.equal(body.referral_count, 1);
    assert.equal(body.bonus_months_earned, 0);
    assert.equal(body.referrals[0].bonus_months, 0);
    env.DB.sqlite.prepare('UPDATE partners SET free_months_earned = 3 WHERE referral_code = ?').run('RVGMUEL1');
    const earned = await referralsGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/referrals?code=RVGMUEL1')
    });
    assert.equal((await earned.json()).bonus_months_earned, 3);

    const engine = read('rovgo-engine.js');
    assert.match(engine, /sessionStorage/);
    assert.match(engine, /rovgo_ref/);
    assert.match(engine, /params.get\("ref"\)/);
  });
});

describe('cron trial reminder and owner digest', () => {
  it('prepares a 30-day founder trial reminder for eligible partners', async () => {
    const env = createEnv({ BREVO_API_KEY: '' });
    const until = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await seedPartner(env, {
      slug: 'trial-partner',
      email: 'trial@example.com',
      referral_code: 'RVGTRIAL1',
      subscription_free_until: until,
      created_at: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
    });
    const result = await runTrialReminder(env, { dryRun: true });
    assert.equal(result.ok, true);
    assert.equal(result.processed, 1);
    assert.equal(result.results[0].commission, '0%');
    const empty = await runTrialReminder(createEnv(), { dryRun: true });
    assert.equal(empty.processed, 0);
  });

  it('compiles a weekly owner digest from real D1 counts', async () => {
    const env = createEnv({ BREVO_API_KEY: '' });
    await seedPartner(env, { created_at: new Date().toISOString() });
    env.DB.sqlite.prepare(
      `INSERT INTO requests (tracking_id, customer_name, customer_email, category, city, canton, description, sector, status)
       VALUES ('10041', 'Kunde', 'digest@example.com', 'K', 'Utzenstorf', 'BE', 'IT', 'K', 'received')`
    ).run();
    const digest = await runOwnerWeeklyDigest(env, { dryRun: true, force: true, now: new Date('2026-12-28T07:00:00Z') });
    assert.equal(digest.ok, true);
    assert.equal(digest.metrics.requests_7d >= 1, true);
    assert.equal(digest.metrics.new_partners_7d >= 1, true);
    assert.equal(Array.isArray(digest.metrics.by_sector), true);
    assert.equal(Array.isArray(digest.metrics.by_canton), true);
  });
});

describe('cache refresh and standing rules', () => {
  it('bumps homepage assets and the service worker cache', () => {
    const index = read('index.html');
    assert.equal(shouldStoreEdgeCache(new Request('https://rovgo.ch/', { method: 'HEAD' }), new Response('')), false);
    assert.equal(shouldStoreEdgeCache(new Request('https://rovgo.ch/'), new Response('<html></html>', { headers: { 'Cache-Control': 'public, max-age=60' } })), false);
    assert.match(index, /\?v=20261228g/);
    assert.match(read('sw.js'), /rovgo-v31-pwa/);
    assert.match(read('sw.js'), /self\.skipWaiting\(\)/);
    assert.match(read('sw.js'), /self\.clients\.claim\(\)/);
    assert.equal(read('sw.js'), read('public/sw.js'));
    assert.equal(existsSync(join(ROOT, 'public/index.html')), false);
    assert.equal(existsSync(join(ROOT, 'ads.txt')), true);
    assert.equal(existsSync(join(ROOT, 'public/ads.txt')), false);
    assert.match(index, /rovgo\.com/);
    assert.match(index, /Koppigenstrasse 13, 3427 Utzenstorf/);
    assert.match(index, /\+41 79 903 14 99/);
    assert.match(index, /"telephone": "\+41 79 903 14 99"/);
  });
});
