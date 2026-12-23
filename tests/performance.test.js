import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { processStripeEvent, rewardGoldPartner } from '../functions/_lib/billing.js';
import { ensureSchema, resetSchemaCache } from '../functions/_lib/db.js';
import {
  STATIC_CACHE_CONTROL,
  isEdgeCacheableRequest
} from '../functions/_lib/edge-cache.js';
import { REGISTRATION_INDEXNOW_URLS } from '../functions/_lib/indexnow.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestPost as registerPost } from '../functions/api/v1/providers/register.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;

function jsonRequest(url, body) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

function validRegistration(overrides = {}) {
  return {
    company_name: 'Cache Partner GmbH',
    email: 'cache-partner@example.com',
    phone: '+41 79 111 22 33',
    sector: 'K',
    city: 'Utzenstorf',
    postal_code: '3427',
    consent: true,
    language: 'de',
    ...overrides
  };
}

function createMemoryCache() {
  const store = new Map();
  return {
    store,
    async match(request) {
      const hit = store.get(String(request.url));
      return hit ? hit.clone() : undefined;
    },
    async put(request, response) {
      store.set(String(request.url), response.clone());
    }
  };
}

async function collectWaitUntil() {
  const pending = [];
  return {
    waitUntil(promise) {
      pending.push(Promise.resolve(promise));
    },
    async flush() {
      await Promise.all(pending);
    }
  };
}

beforeEach(() => {
  globalThis.__rovgoRateLimitStore = new Map();
  globalThis.caches = { default: createMemoryCache() };
  globalThis.fetch = async (url) => {
    const href = String(url);
    if (href.includes('api.indexnow.org')) {
      return new Response('{}', { status: 200 });
    }
    if (href.includes('api.brevo.com')) {
      return new Response(JSON.stringify({ messageId: 'msg_perf' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return originalFetch(url);
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.caches = originalCaches;
});

describe('edge cache headers', () => {
  it('sets shared Cache-Control on static pages and sitemaps', async () => {
    const paths = [
      'https://rovgo.ch/',
      'https://rovgo.ch/partner-werden',
      'https://rovgo.ch/impressum',
      'https://rovgo.ch/datenschutz',
      'https://rovgo.ch/agb',
      'https://rovgo.ch/sitemap.xml',
      'https://rovgo.ch/sitemap-core.xml',
      'https://rovgo.ch/sitemap-partners.xml'
    ];

    for (const href of paths) {
      const pending = await collectWaitUntil();
      const response = await middleware({
        env: {},
        request: new Request(href),
        waitUntil: pending.waitUntil,
        next: async () => new Response('ok', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        })
      });
      await pending.flush();
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Cache-Control'), STATIC_CACHE_CONTROL);
      assert.match(response.headers.get('Cache-Control'), /s-maxage=3600/);
      assert.match(response.headers.get('Cache-Control'), /stale-while-revalidate=86400/);
      assert.match(response.headers.get('Cache-Control'), /max-age=60/);
      assert.equal(
        response.headers.get('Strict-Transport-Security'),
        'max-age=31536000; includeSubDomains; preload'
      );
      assert.ok(response.headers.get('Content-Security-Policy'));
      assert.ok(response.headers.get('Permissions-Policy'));
    }
  });

  it('does not cache API, MCP, webhook, or personalized responses', async () => {
    const blocked = [
      'https://rovgo.ch/api/v1/providers/register',
      'https://rovgo.ch/api/v1/ecosystem/verify',
      'https://rovgo.ch/mcp',
      'https://rovgo.ch/api/webhooks/stripe',
      'https://rovgo.ch/?track=10001',
      'https://rovgo.ch/partner-werden?ref=RVGHOST1'
    ];
    for (const href of blocked) {
      assert.equal(isEdgeCacheableRequest(new Request(href)), false, href);
      const response = await middleware({
        env: {},
        request: new Request(href),
        next: async () => new Response('dynamic', { status: 200 })
      });
      const cacheControl = String(response.headers.get('Cache-Control') || '');
      assert.equal(cacheControl.includes('s-maxage=3600'), false, href);
    }

    const api = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/api/v1/ai-request'),
      next: async () => new Response('{"ok":true}', { status: 200 })
    });
    assert.equal(api.headers.get('Cache-Control'), 'no-store');
  });

  it('serves a second static request from the Cache API', async () => {
    let originHits = 0;
    const pending = await collectWaitUntil();
    const first = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/partner-werden'),
      waitUntil: pending.waitUntil,
      next: async () => {
        originHits += 1;
        return new Response('partner-page', { status: 200 });
      }
    });
    await pending.flush();
    assert.equal(await first.text(), 'partner-page');
    assert.equal(originHits, 1);

    const second = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/partner-werden'),
      next: async () => {
        originHits += 1;
        return new Response('should-not-run', { status: 200 });
      }
    });
    assert.equal(await second.text(), 'partner-page');
    assert.equal(originHits, 1);
    assert.equal(second.headers.get('Cache-Control'), STATIC_CACHE_CONTROL);
  });

  it('keeps Pages _headers aligned with root and public mirrors', () => {
    const headers = readFileSync(join(ROOT, '_headers'), 'utf8');
    assert.equal(headers, readFileSync(join(ROOT, 'public/_headers'), 'utf8'));
    assert.match(headers, /s-maxage=3600/);
    assert.match(headers, /stale-while-revalidate=86400/);
    assert.match(headers, /\/partner-werden/);
    assert.match(headers, /\/sitemap-partners\.xml/);
    assert.match(headers, /\/api\/\*/);
    assert.match(headers, /Cache-Control: no-store/);
  });
});

describe('automatic IndexNow on registration', () => {
  it('notifies IndexNow in the background after a new provider is stored', async () => {
    const env = createEnv();
    const calls = [];
    globalThis.fetch = async (url, init = {}) => {
      calls.push({ href: String(url), init });
      return new Response('{}', { status: 200 });
    };
    const pending = await collectWaitUntil();
    const response = await registerPost({
      env,
      waitUntil: pending.waitUntil,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration())
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.created, true);
    await pending.flush();

    const indexNowCalls = calls.filter((call) => call.href.includes('api.indexnow.org'));
    assert.equal(indexNowCalls.length, 1);
    const payload = JSON.parse(indexNowCalls[0].init.body);
    assert.equal(payload.key, 'cacfd2a5091778bde712875d6f581230');
    assert.deepEqual(payload.urlList, REGISTRATION_INDEXNOW_URLS);
    assert.equal(payload.urlList.includes('https://rovgo.ch/partner-werden'), true);
    assert.equal(payload.urlList.some((url) => url.includes('/providers/')), false);
    resetSchemaCache(env.DB);
  });

  it('does not notify IndexNow for validation, honeypot, or duplicate registrations', async () => {
    const env = createEnv();
    const calls = [];
    globalThis.fetch = async (url, init = {}) => {
      calls.push({ href: String(url), init });
      return new Response('{}', { status: 200 });
    };

    const invalid = await collectWaitUntil();
    const invalidResponse = await registerPost({
      env,
      waitUntil: invalid.waitUntil,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', { email: 'bad' })
    });
    assert.equal(invalidResponse.status, 400);
    await invalid.flush();

    const honeypot = await collectWaitUntil();
    const honeypotResponse = await registerPost({
      env,
      waitUntil: honeypot.waitUntil,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        email: 'bot-cache@example.com',
        website: 'https://spam.example'
      }))
    });
    assert.equal(honeypotResponse.status, 200);
    await honeypot.flush();

    const first = await collectWaitUntil();
    const created = await registerPost({
      env,
      waitUntil: first.waitUntil,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        email: 'dup-cache@example.com'
      }))
    });
    assert.equal(created.status, 201);
    await first.flush();

    const duplicate = await collectWaitUntil();
    const duplicateResponse = await registerPost({
      env,
      waitUntil: duplicate.waitUntil,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        email: 'dup-cache@example.com'
      }))
    });
    assert.equal(duplicateResponse.status, 200);
    await duplicate.flush();

    const indexNowCalls = calls.filter((call) => call.href.includes('api.indexnow.org'));
    assert.equal(indexNowCalls.length, 1);
    resetSchemaCache(env.DB);
  });

  it('keeps registration successful when IndexNow fails', async () => {
    const env = createEnv();
    globalThis.fetch = async (url) => {
      if (String(url).includes('api.indexnow.org')) throw new Error('indexnow down');
      return new Response('{}', { status: 200 });
    };
    const pending = await collectWaitUntil();
    const response = await registerPost({
      env,
      waitUntil: pending.waitUntil,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        email: 'indexnow-fail@example.com'
      }))
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.created, true);
    await pending.flush();
    resetSchemaCache(env.DB);
  });
});

describe('idempotent GOLD PARTNER reward', () => {
  async function seedReferrer(env, code) {
    await ensureSchema(env.DB);
    env.DB.sqlite.prepare(
      `INSERT INTO partners (
        slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
        tier, status, referral_code, referred_by, subscription_status
      ) VALUES (?, ?, ?, ?, '', 'K', '3427', 'Utzenstorf', 'BE', 'CH', 'tier1_29chf', 'active', ?, '', 'tier1_29chf')`
    ).run(`gold-${code.toLowerCase()}`, `Gold ${code}`, `Gold ${code}`, `${code.toLowerCase()}@example.com`, code);
    return env.DB.sqlite.prepare(`SELECT * FROM partners WHERE referral_code = ?`).get(code);
  }

  async function payReferral(env, code, index) {
    return processStripeEvent(env, {
      id: `evt_${code}_${index}`,
      type: 'checkout.session.completed',
      data: {
        object: {
          id: `cs_${code}_${index}`,
          customer: `cus_${code}_${index}`,
          amount_total: 2900,
          currency: 'chf',
          payment_method_types: ['card'],
          customer_details: { email: `${code.toLowerCase()}-${index}@example.com`, name: `Referral ${index}` },
          metadata: { referred_by: code, sector: 'IT' }
        }
      }
    });
  }

  it('does not reward three pending registrations', async () => {
    const env = createEnv();
    const referrer = await seedReferrer(env, 'RVGPEND1');
    for (let i = 1; i <= 3; i += 1) {
      const response = await registerPost({
        env,
        request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
          email: `pending-${i}@example.com`,
          company_name: `Pending ${i}`,
          referred_by: 'RVGPEND1'
        }))
      });
      assert.equal(response.status, 201);
    }
    const updated = env.DB.sqlite.prepare(
      `SELECT gold_partner, free_months_earned FROM partners WHERE id = ?`
    ).get(referrer.id);
    assert.equal(Number(updated.gold_partner || 0), 0);
    assert.equal(Number(updated.free_months_earned || 0), 0);
    resetSchemaCache(env.DB);
  });

  it('grants gold_partner and 90 days after 3 activated referrals, then again at 6', async () => {
    const env = createEnv();
    const referrer = await seedReferrer(env, 'RVGGOLD6');

    for (let i = 1; i <= 3; i += 1) {
      const paid = await payReferral(env, 'RVGGOLD6', i);
      assert.equal(paid.ok, true);
    }

    const afterThree = env.DB.sqlite.prepare(
      `SELECT gold_partner, free_months_earned, subscription_free_until, status FROM partners WHERE id = ?`
    ).get(referrer.id);
    assert.equal(Number(afterThree.gold_partner), 1);
    assert.equal(Number(afterThree.free_months_earned), 3);
    assert.equal(afterThree.status, 'active');
    assert.ok(afterThree.subscription_free_until);
    const firstUntil = Date.parse(afterThree.subscription_free_until);
    assert.ok(firstUntil > Date.now() + 80 * 24 * 60 * 60 * 1000);

    const subscription = env.DB.sqlite.prepare(
      `SELECT gold_partner, free_until FROM subscriptions WHERE email = ?`
    ).get('rvggold6@example.com');
    assert.equal(Number(subscription.gold_partner), 1);
    assert.ok(subscription.free_until);

    const retry = await rewardGoldPartner(env, referrer);
    assert.equal(retry.rewarded, false);
    const afterRetry = env.DB.sqlite.prepare(
      `SELECT free_months_earned, subscription_free_until FROM partners WHERE id = ?`
    ).get(referrer.id);
    assert.equal(Number(afterRetry.free_months_earned), 3);
    assert.equal(afterRetry.subscription_free_until, afterThree.subscription_free_until);

    for (let i = 4; i <= 6; i += 1) {
      const paid = await payReferral(env, 'RVGGOLD6', i);
      assert.equal(paid.ok, true);
    }
    const afterSix = env.DB.sqlite.prepare(
      `SELECT gold_partner, free_months_earned, subscription_free_until FROM partners WHERE id = ?`
    ).get(referrer.id);
    assert.equal(Number(afterSix.gold_partner), 1);
    assert.equal(Number(afterSix.free_months_earned), 6);
    assert.ok(Date.parse(afterSix.subscription_free_until) > firstUntil + 80 * 24 * 60 * 60 * 1000);

    const rewards = env.DB.sqlite.prepare(
      `SELECT COUNT(*) AS total FROM gold_partner_rewards WHERE referrer_partner_id = ?`
    ).get(referrer.id);
    assert.equal(Number(rewards.total), 2);
    resetSchemaCache(env.DB);
  });

  it('does not double-grant when rewardGoldPartner is retried concurrently', async () => {
    const env = createEnv();
    const referrer = await seedReferrer(env, 'RVGRACE1');
    for (let i = 1; i <= 3; i += 1) {
      env.DB.sqlite.prepare(
        `INSERT INTO partners (
          slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
          tier, status, referral_code, referred_by, subscription_status
        ) VALUES (?, ?, ?, ?, '', 'K', '3427', 'Utzenstorf', 'BE', 'CH', 'tier1_29chf', 'active', ?, 'RVGRACE1', 'tier1_29chf')`
      ).run(`race-${i}`, `Race ${i}`, `Race ${i}`, `race-${i}@example.com`, `RVGRMEM${i}`);
      const referred = env.DB.sqlite.prepare(`SELECT id FROM partners WHERE email = ?`).get(`race-${i}@example.com`);
      env.DB.sqlite.prepare(
        `INSERT INTO referrals (referrer_partner_id, referred_partner_id, status, rewarded) VALUES (?, ?, 'active', 0)`
      ).run(referrer.id, referred.id);
    }

    const [first, second] = await Promise.all([
      rewardGoldPartner(env, referrer),
      rewardGoldPartner(env, referrer)
    ]);
    assert.equal(first.rewarded || second.rewarded, true);

    const updated = env.DB.sqlite.prepare(
      `SELECT gold_partner, free_months_earned FROM partners WHERE id = ?`
    ).get(referrer.id);
    assert.equal(Number(updated.gold_partner), 1);
    assert.equal(Number(updated.free_months_earned), 3);
    const rewards = env.DB.sqlite.prepare(
      `SELECT COUNT(*) AS total FROM gold_partner_rewards WHERE referrer_partner_id = ?`
    ).get(referrer.id);
    assert.equal(Number(rewards.total), 1);
    resetSchemaCache(env.DB);
  });
});

describe('AI discovery registration path', () => {
  it('lists https://rovgo.ch/partner-werden in llms.txt, mcp.json, and homepage JSON-LD', () => {
    const llms = readFileSync(join(ROOT, 'llms.txt'), 'utf8');
    const mcp = readFileSync(join(ROOT, '.well-known/mcp.json'), 'utf8');
    const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
    assert.match(llms, /https:\/\/rovgo\.ch\/partner-werden/);
    assert.match(mcp, /https:\/\/rovgo\.ch\/partner-werden/);
    assert.match(index, /https:\/\/rovgo\.ch\/partner-werden/);
    assert.match(index, /"@type": "Organization"/);
    assert.match(index, /"@type": "Service"/);
    assert.match(index, /"@type": "FAQPage"/);
    assert.match(index, /"url": "https:\/\/rovgo.ch\/"/);
    assert.equal(readFileSync(join(ROOT, 'llms.txt'), 'utf8'), readFileSync(join(ROOT, 'public/llms.txt'), 'utf8'));
    assert.equal(
      readFileSync(join(ROOT, '.well-known/mcp.json'), 'utf8'),
      readFileSync(join(ROOT, 'public/.well-known/mcp.json'), 'utf8')
    );
    assert.match(index, /countries\.js" defer/);
    assert.match(index, /i18n\.js" defer/);
  });
});
