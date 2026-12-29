import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { processStripeEvent, rewardGoldPartner, verifyStripeSignature } from '../functions/_lib/billing.js';
import { ensureSchema, resetSchemaCache } from '../functions/_lib/db.js';
import { rankPartnersByProximity } from '../functions/_lib/geo.js';
import { persistAndNotify } from '../functions/_lib/intake.js';
import {
  MATCH_TOKEN_TTL_SECONDS,
  hashMatchToken,
  mintMatchToken,
  verifyMatchToken
} from '../functions/_lib/match-token.js';
import { acceptMatchToken, runGeoMatch } from '../functions/_lib/matching.js';
import { hmacSha256Hex } from '../functions/_lib/crypto.js';
import { enforceRateLimit, MAX_REQUESTS } from '../functions/_lib/rate-limit.js';
import { SCHEMA_STATEMENTS, SCHEMA_VERSION, SQLITE_SEQUENCE_SEED } from '../functions/_lib/schema.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestPost as matchPost } from '../functions/api/v1/match.js';
import { onRequestPost as stripePost } from '../functions/api/webhooks/stripe.js';
import { createEnv, createMemoryD1 } from './d1-mock.js';

const SCHEMA_VERSION_SELECT = `SELECT value FROM schema_meta WHERE key = 'schema_version' LIMIT 1`;

const LIVE_REQUESTS_DDL = `CREATE TABLE requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT,
  category TEXT NOT NULL,
  city TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT DEFAULT 'open',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`;

const LIVE_PROVIDERS_DDL = `CREATE TABLE providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  category TEXT NOT NULL,
  city TEXT NOT NULL,
  country TEXT DEFAULT 'CH',
  is_founding_member INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`;

function createLiveRovgoDb() {
  const db = createMemoryD1();
  db.sqlite.exec(LIVE_REQUESTS_DDL);
  db.sqlite.exec(LIVE_PROVIDERS_DDL);
  db.sqlite.prepare(
    `INSERT INTO requests (customer_name, customer_email, customer_phone, category, city, description, status)
     VALUES ('Live Customer', 'live-customer@example.com', '', 'IT', 'Utzenstorf', 'Existing live request', 'open')`
  ).run();
  db.sqlite.prepare(
    `INSERT INTO providers (company_name, email, phone, category, city, country, is_founding_member)
     VALUES ('Utzenstorf IT GmbH', 'provider@example.com', '', 'IT', 'Utzenstorf', 'CH', 1)`
  ).run();
  return db;
}

function schemaQueries(db) {
  return (db.queries || []).map((sql) => String(sql).replace(/\s+/g, ' ').trim());
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const sentMail = [];
const originalFetch = globalThis.fetch;

function jsonRequest(url, body, headers = {}) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

async function seedPartner(db, partner) {
  await db.prepare(
    `INSERT INTO partners (
      slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country, tier, status, referral_code, referred_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    partner.slug,
    partner.company_name,
    partner.contact_name || partner.company_name,
    partner.email,
    partner.phone || '',
    partner.sector,
    partner.postal_code || '',
    partner.city || '',
    partner.canton || 'BE',
    partner.country || 'CH',
    partner.tier || 'free',
    partner.status || 'active',
    partner.referral_code || null,
    partner.referred_by || null
  ).run();
  return db.prepare(`SELECT * FROM partners WHERE email = ?`).bind(partner.email).first();
}

async function seedRequest(db, request) {
  await db.prepare(
    `INSERT INTO requests (
      tracking_id, form_type, sector, postal_code, city, country, customer_name, customer_email, customer_phone, language, description, source, status
    ) VALUES (?, 'anfrage', ?, ?, ?, 'CH', ?, ?, ?, 'de', ?, 'test', 'received')`
  ).bind(
    request.tracking_id,
    request.sector,
    request.postal_code,
    request.city,
    request.customer_name,
    request.customer_email,
    request.customer_phone || '',
    request.description
  ).run();
  return db.prepare(`SELECT * FROM requests WHERE tracking_id = ?`).bind(request.tracking_id).first();
}

beforeEach(() => {
  sentMail.length = 0;
  globalThis.__rovgoRateLimitStore = new Map();
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    if (href.includes('api.brevo.com')) {
      sentMail.push(JSON.parse(options.body || '{}'));
      return new Response(JSON.stringify({ messageId: `msg_${sentMail.length}` }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (href.includes('api.indexnow.org')) {
      return new Response('{}', { status: 200 });
    }
    return originalFetch(url, options);
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('D1 auto-migration', () => {
  it('creates schema.sql tables idempotently and starts request ids at 10001', async () => {
    const db = createMemoryD1();
    const first = await ensureSchema(db);
    const second = await ensureSchema(db);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);

    const tables = db.sqlite.prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`
    ).all().map((row) => row.name);
    for (const name of ['schema_meta', 'providers', 'partners', 'requests', 'matches', 'payments', 'subscriptions', 'referrals', 'gold_partner_rewards', 'rate_limits']) {
      assert.equal(tables.includes(name), true, `missing table ${name}`);
    }

    const seq = db.sqlite.prepare(`SELECT seq FROM sqlite_sequence WHERE name = 'requests'`).get();
    assert.equal(Number(seq.seq), 10000);

    db.sqlite.prepare(
      `INSERT INTO requests (tracking_id, customer_name, customer_email) VALUES ('10001', 'Ada', 'ada@example.com')`
    ).run();
    const row = db.sqlite.prepare(`SELECT id FROM requests WHERE tracking_id = '10001'`).get();
    assert.equal(Number(row.id), 10001);

    await ensureSchema(db);
    const seqAfter = db.sqlite.prepare(`SELECT seq FROM sqlite_sequence WHERE name = 'requests'`).get();
    assert.equal(Number(seqAfter.seq), 10001);
    resetSchemaCache(db);
  });

  it('keeps ensureSchema statements aligned with schema.sql objects', () => {
    const schemaSql = readFileSync(join(ROOT, 'schema.sql'), 'utf8');
    for (const statement of SCHEMA_STATEMENTS) {
      const compact = statement.replace(/\s+/g, ' ').trim();
      const table = compact.match(/CREATE TABLE IF NOT EXISTS (\w+)/);
      const index = compact.match(/CREATE INDEX IF NOT EXISTS (\w+)/);
      if (table) assert.match(schemaSql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table[1]}`));
      if (index) assert.match(schemaSql, new RegExp(`CREATE INDEX IF NOT EXISTS ${index[1]}`));
    }
    assert.match(schemaSql, /INSERT INTO sqlite_sequence/);
    assert.match(SQLITE_SEQUENCE_SEED, /INSERT INTO sqlite_sequence/);
    assert.match(schemaSql, /CREATE TABLE IF NOT EXISTS schema_meta/);
    assert.equal(schemaSql.includes("schema_version"), false);
    assert.equal(SCHEMA_VERSION, '11');
  });
});

describe('schema_meta cold-start fast path', () => {
  it('migrates a fresh DB once and stores schema_version = 11 in schema_meta', async () => {
    const db = createMemoryD1();
    const first = await ensureSchema(db);
    assert.equal(first.ok, true);
    assert.equal(first.initialized, true);

    const version = db.sqlite.prepare(SCHEMA_VERSION_SELECT).get();
    assert.equal(String(version.value), '11');
    resetSchemaCache(db);
  });

  it('uses only the schema_meta SELECT on a subsequent cold start and runs zero ALTER TABLE statements', async () => {
    const db = createMemoryD1();
    await ensureSchema(db);
    resetSchemaCache(db);
    db.queries.length = 0;

    const cold = await ensureSchema(db);
    assert.equal(cold.ok, true);
    assert.equal(cold.cached, false);
    assert.equal(cold.fast_path, true);

    const queries = schemaQueries(db);
    assert.deepEqual(queries, [SCHEMA_VERSION_SELECT]);
    assert.equal(queries.some((sql) => /ALTER TABLE/i.test(sql)), false);
    assert.equal(queries.some((sql) => /CREATE TABLE/i.test(sql)), false);
    assert.equal(queries.some((sql) => /CREATE INDEX/i.test(sql)), false);
    resetSchemaCache(db);
  });

  it('migrates pre-existing rovgo-db requests and providers tables without losing data', async () => {
    const db = createLiveRovgoDb();
    const migrated = await ensureSchema(db);
    assert.equal(migrated.ok, true);

    const request = db.sqlite.prepare(
      `SELECT customer_email, category, city, description FROM requests WHERE id = 1`
    ).get();
    assert.equal(request.customer_email, 'live-customer@example.com');
    assert.equal(request.category, 'IT');
    assert.equal(request.city, 'Utzenstorf');
    assert.equal(request.description, 'Existing live request');

    const provider = db.sqlite.prepare(
      `SELECT email, category, city, country FROM providers WHERE id = 1`
    ).get();
    assert.equal(provider.email, 'provider@example.com');
    assert.equal(provider.category, 'IT');
    assert.equal(provider.city, 'Utzenstorf');
    assert.equal(provider.country, 'CH');

    const requestCols = db.sqlite.prepare(`PRAGMA table_info(requests)`).all().map((row) => row.name);
    for (const column of ['id', 'customer_name', 'customer_email', 'category', 'city', 'tracking_id', 'sector', 'source_platform']) {
      assert.equal(requestCols.includes(column), true, `requests missing ${column}`);
    }
    const providerCols = db.sqlite.prepare(`PRAGMA table_info(providers)`).all().map((row) => row.name);
    for (const column of ['id', 'company_name', 'email', 'category', 'city', 'sector', 'status', 'source_platform']) {
      assert.equal(providerCols.includes(column), true, `providers missing ${column}`);
    }

    const version = db.sqlite.prepare(SCHEMA_VERSION_SELECT).get();
    assert.equal(String(version.value), '11');
    resetSchemaCache(db);
  });

  it('re-runs migration when schema_version is older and then stores schema_version = 11', async () => {
    const db = createMemoryD1();
    await ensureSchema(db);
    resetSchemaCache(db);
    db.sqlite.prepare(`UPDATE schema_meta SET value = '1' WHERE key = 'schema_version'`).run();
    db.queries.length = 0;

    const remigrated = await ensureSchema(db);
    assert.equal(remigrated.ok, true);
    assert.notEqual(remigrated.fast_path, true);

    const queries = schemaQueries(db);
    assert.equal(queries[0], SCHEMA_VERSION_SELECT);
    assert.equal(queries.some((sql) => /CREATE TABLE IF NOT EXISTS schema_meta/i.test(sql)), true);

    const version = db.sqlite.prepare(SCHEMA_VERSION_SELECT).get();
    assert.equal(String(version.value), '11');
    resetSchemaCache(db);
  });
});

describe('security headers', () => {
  it('returns HSTS alongside the existing security headers', async () => {
    const response = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/'),
      next: async () => new Response('ok', {
        status: 200,
        headers: { 'Access-Control-Allow-Origin': '*' }
      })
    });

    assert.equal(response.status, 200);
    assert.equal(
      response.headers.get('Strict-Transport-Security'),
      'max-age=31536000; includeSubDomains; preload'
    );
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(response.headers.get('X-Frame-Options'), 'SAMEORIGIN');
    assert.equal(response.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
    assert.ok(response.headers.get('Permissions-Policy'));
    assert.match(response.headers.get('Content-Security-Policy'), /default-src 'self'/);
    assert.match(response.headers.get('Link'), /rel="ai-plugin"/);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
  });
});

describe('geo ranking and match tokens', () => {
  it('ranks exact PLZ first, then nearest Swiss PLZ, then city/canton/country', () => {
    const ranked = rankPartnersByProximity([
      { id: 1, postal_code: '8000', city: 'Zürich', canton: 'ZH', country: 'CH' },
      { id: 2, postal_code: '3427', city: 'Utzenstorf', canton: 'BE', country: 'CH' },
      { id: 3, postal_code: '3400', city: 'Burgdorf', canton: 'BE', country: 'CH' },
      { id: 4, postal_code: '3000', city: 'Bern', canton: 'BE', country: 'CH' },
      { id: 5, postal_code: '3425', city: 'Koppigen', canton: 'BE', country: 'CH' },
      { id: 6, postal_code: '1200', city: 'Genève', canton: 'GE', country: 'CH' }
    ], { postal_code: '3427', city: 'Utzenstorf', canton: 'BE', country: 'CH' }, 5);

    assert.deepEqual(ranked.map((partner) => partner.id), [2, 5, 3, 4, 6]);
  });

  it('mints and verifies HMAC tokens and fails closed on tampering or expiry', async () => {
    const secret = 'unit-test-secret';
    const token = await mintMatchToken(secret, {
      match_id: 11,
      request_id: 22,
      partner_id: 33,
      exp: Math.floor(Date.now() / 1000) + MATCH_TOKEN_TTL_SECONDS
    });
    const verified = await verifyMatchToken(secret, token);
    assert.equal(verified.ok, true);
    assert.equal(verified.payload.match_id, 11);

    const tampered = `${token.slice(0, -2)}aa`;
    const rejected = await verifyMatchToken(secret, tampered);
    assert.equal(rejected.ok, false);

    const expired = await mintMatchToken(secret, {
      match_id: 11,
      request_id: 22,
      partner_id: 33,
      exp: Math.floor(Date.now() / 1000) - 10
    });
    const expiredResult = await verifyMatchToken(secret, expired);
    assert.equal(expiredResult.ok, false);
    assert.equal(expiredResult.reason, 'expired');
  });
});

describe('geo matching and one-click accept', () => {
  it('matches nearest partners, emails signed links, and accepts once', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'near-it',
      company_name: 'Utzenstorf IT',
      email: 'near@example.com',
      sector: 'K',
      postal_code: '3427',
      city: 'Utzenstorf'
    });
    await seedPartner(env.DB, {
      slug: 'mid-it',
      company_name: 'Burgdorf IT',
      email: 'mid@example.com',
      sector: 'IT',
      postal_code: '3400',
      city: 'Burgdorf'
    });
    await seedPartner(env.DB, {
      slug: 'far-it',
      company_name: 'Zurich IT',
      email: 'far@example.com',
      sector: 'K',
      postal_code: '8000',
      city: 'Zürich',
      canton: 'ZH'
    });
    await seedPartner(env.DB, {
      slug: 'other-sector',
      company_name: 'Other Bau',
      email: 'bau@example.com',
      sector: 'F',
      postal_code: '3427',
      city: 'Utzenstorf'
    });

    const request = await seedRequest(env.DB, {
      tracking_id: '10001',
      sector: 'K',
      postal_code: '3427',
      city: 'Utzenstorf',
      customer_name: 'Lara Muster',
      customer_email: 'lara@example.com',
      customer_phone: '+41 79 000 00 00',
      description: 'Need a website. Contact me at hidden@example.com'
    });

    const matched = await runGeoMatch(env, request);
    assert.equal(matched.ok, true);
    assert.equal(matched.matched, 2);
    assert.equal(matched.partners[0].company_name, 'Utzenstorf IT');
    assert.equal(matched.partners.some((partner) => partner.company_name === 'Zurich IT'), false);
    assert.equal(sentMail.length, 2);
    assert.equal(sentMail.some((mail) => (mail.to || []).some((item) => item.email === 'far@example.com')), false);
    assert.equal(sentMail[0].htmlContent.includes('hidden@example.com'), false);
    assert.match(sentMail[0].htmlContent, /api\/v1\/match\?action=accept&amp;token=/);

    const tokenMatch = sentMail[0].textContent.match(/token=([^\s]+)/);
    assert.ok(tokenMatch);
    const token = decodeURIComponent(tokenMatch[1]);
    const stored = await env.DB.prepare(`SELECT token_hash, status FROM matches WHERE partner_id = ?`)
      .bind(matched.partners[0].partner_id)
      .first();
    assert.equal(stored.token_hash, await hashMatchToken(token));

    const accepted = await acceptMatchToken(env, token);
    assert.equal(accepted.status, 200);
    assert.match(accepted.html, /lara@example.com/);
    assert.match(accepted.html, /10001/);

    const second = await acceptMatchToken(env, token);
    assert.equal(second.status, 200);

    const otherTokenMatch = sentMail[1].textContent.match(/token=([^\s]+)/);
    const otherAccept = await acceptMatchToken(env, decodeURIComponent(otherTokenMatch[1]));
    assert.equal(otherAccept.status, 409);

    const reminder = await env.DB.prepare(
      `SELECT status FROM payments WHERE stripe_event_id = ?`
    ).bind(`rovgo:partner-pro-reminder:${matched.partners[0].partner_id}`).first();
    assert.equal(reminder.status, 'reminder_sent');
  });

  it('returns 503 when MATCH_TOKEN_SECRET is missing', async () => {
    const env = createEnv({ MATCH_TOKEN_SECRET: '' });
    const response = await matchPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/match', {
        sector: 'IT',
        postal_code: '3427',
        city: 'Utzenstorf',
        customer_name: 'Lara Muster',
        customer_email: 'lara@example.com',
        description: 'Need a multilingual website'
      })
    });
    assert.equal(response.status, 503);
  });
});

describe('intake auto-match', () => {
  it('triggers matching after a stored request when secrets and D1 exist', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'auto-it',
      company_name: 'Auto IT',
      email: 'auto@example.com',
      sector: 'K',
      postal_code: '3427',
      city: 'Utzenstorf'
    });

    const created = await persistAndNotify(env, {
      form_type: 'anfrage',
      sector: 'K',
      postal_code: '3427',
      city: 'Utzenstorf',
      country: 'CH',
      customer_name: 'Nora Beispiel',
      customer_email: 'nora@example.com',
      customer_phone: '',
      language: 'de',
      description: 'Need IT support in Utzenstorf',
      source: 'test',
      status: 'received'
    });

    assert.equal(created.stored, true);
    const matches = await env.DB.prepare(`SELECT COUNT(*) AS total FROM matches`).first();
    assert.equal(Number(matches.total), 1);
  });
});

describe('Stripe webhook, invoices, and GOLD PARTNER', () => {
  it('verifies Stripe signatures and rejects replayed timestamps', async () => {
    const secret = 'whsec_test_stripe_secret';
    const body = '{"id":"evt_1"}';
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = await hmacSha256Hex(secret, `${timestamp}.${body}`);
    const ok = await verifyStripeSignature(body, `t=${timestamp},v1=${signature}`, secret);
    assert.equal(ok.ok, true);

    const bad = await verifyStripeSignature(body, `t=${timestamp},v1=deadbeef`, secret);
    assert.equal(bad.ok, false);
    assert.equal(bad.status, 401);

    const stale = await verifyStripeSignature(
      body,
      `t=${timestamp - 1000},v1=${await hmacSha256Hex(secret, `${timestamp - 1000}.${body}`)}`,
      secret
    );
    assert.equal(stale.ok, false);
    assert.equal(stale.status, 401);
  });

  it('activates a partner, sends a Swiss invoice, and ignores duplicate events', async () => {
    const env = createEnv();
    const event = {
      id: 'evt_checkout_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_1',
          customer: 'cus_123',
          customer_email: 'partner@example.com',
          amount_total: 2900,
          currency: 'chf',
          payment_method_types: ['card', 'twint'],
          customer_details: { email: 'partner@example.com', name: 'Pixel GmbH' },
          metadata: { sector: 'IT', postal_code: '3427', city: 'Utzenstorf', country: 'CH' }
        }
      }
    };

    const first = await processStripeEvent(env, event);
    assert.equal(first.ok, true);
    assert.equal(first.duplicate, false);
    const partner = await env.DB.prepare(`SELECT * FROM partners WHERE email = ?`).bind('partner@example.com').first();
    assert.equal(partner.status, 'active');
    assert.ok(partner.referral_code);
    assert.equal(partner.stripe_customer_id, 'cus_123');
    assert.equal(partner.source_platform, 'rovgo');
    const payment = await env.DB.prepare(`SELECT source_platform FROM payments WHERE stripe_event_id = ?`).bind('evt_checkout_1').first();
    assert.equal(payment.source_platform, 'rovgo');
    assert.equal(sentMail.some((mail) => String(mail.subject).includes('Rechnung')), true);
    assert.equal(sentMail.some((mail) => String(mail.htmlContent).includes('CH') || String(mail.htmlContent).includes('Utzenstorf')), true);

    const mailCount = sentMail.length;
    const duplicate = await processStripeEvent(env, event);
    assert.equal(duplicate.duplicate, true);
    assert.equal(sentMail.length, mailCount);

    const raw = JSON.stringify(event);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = await hmacSha256Hex(env.STRIPE_WEBHOOK_SECRET, `${timestamp}.${raw}`);
    const replay = await stripePost({
      env,
      request: new Request('https://rovgo.ch/api/webhooks/stripe', {
        method: 'POST',
        headers: { 'Stripe-Signature': `t=${timestamp},v1=${signature}` },
        body: raw
      })
    });
    const replayBody = await replay.json();
    assert.equal(replay.status, 200);
    assert.equal(replayBody.duplicate, true);
  });

  it('rewards GOLD PARTNER after 3 activated referrals', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const referrer = await seedPartner(env.DB, {
      slug: 'gold-referrer',
      company_name: 'Gold Referrer',
      email: 'gold@example.com',
      sector: 'K',
      postal_code: '3427',
      city: 'Utzenstorf',
      referral_code: 'RVGGOLD1',
      status: 'active',
      tier: 'tier1_29chf'
    });

    for (let i = 1; i <= 3; i += 1) {
      const result = await processStripeEvent(env, {
        id: `evt_ref_${i}`,
        type: 'checkout.session.completed',
        data: {
          object: {
            id: `cs_ref_${i}`,
            customer: `cus_ref_${i}`,
            amount_total: 2900,
            currency: 'chf',
            payment_method_types: ['card'],
            customer_details: { email: `ref${i}@example.com`, name: `Referral ${i}` },
            metadata: { referred_by: 'RVGGOLD1', sector: 'IT' }
          }
        }
      });
      assert.equal(result.ok, true);
    }

    const updated = await env.DB.prepare(`SELECT free_months_earned FROM partners WHERE id = ?`).bind(referrer.id).first();
    assert.equal(Number(updated.free_months_earned), 3);
    const rewarded = await env.DB.prepare(
      `SELECT COUNT(*) AS total FROM referrals WHERE referrer_partner_id = ? AND rewarded = 1`
    ).bind(referrer.id).first();
    assert.equal(Number(rewarded.total), 3);
    assert.equal(sentMail.some((mail) => String(mail.subject).includes('GOLD PARTNER')), true);

    const again = await rewardGoldPartner(env, referrer);
    assert.equal(again.rewarded, false);
  });

  it('sends a checkout expiry reminder only once', async () => {
    const env = createEnv();
    const event = {
      id: 'evt_expired_1',
      type: 'checkout.session.expired',
      data: {
        object: {
          id: 'cs_expired_1',
          amount_total: 1400,
          currency: 'chf',
          customer_details: { email: 'recover@example.com', name: 'Recover Partner' }
        }
      }
    };
    const first = await processStripeEvent(env, event);
    assert.equal(first.ok, true);
    assert.equal(sentMail.length, 1);
    assert.match(sentMail[0].textContent, /buy\.stripe\.com/);
    assert.match(sentMail[0].textContent, /CH11 8080 8006 7340 0966 3/);

    const second = await processStripeEvent(env, event);
    assert.equal(second.duplicate, true);
    assert.equal(sentMail.length, 1);
  });

  it('returns 503 when STRIPE_WEBHOOK_SECRET is missing', async () => {
    const env = createEnv({ STRIPE_WEBHOOK_SECRET: '' });
    const response = await stripePost({
      env,
      request: new Request('https://rovgo.ch/api/webhooks/stripe', {
        method: 'POST',
        body: '{}'
      })
    });
    assert.equal(response.status, 503);
  });
});

describe('rate limiting', () => {
  it('allows 5 requests and blocks the 6th', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    let blocked = null;
    for (let i = 0; i < MAX_REQUESTS + 1; i += 1) {
      blocked = await enforceRateLimit({
        env,
        request: new Request('https://rovgo.ch/api/v1/ai-request', {
          method: 'POST',
          headers: { 'CF-Connecting-IP': '203.0.113.10' }
        })
      });
    }
    assert.ok(blocked);
    assert.equal(blocked.status, 429);
  });
});

describe('live site preservation', () => {
  it('keeps sitemap totals, Stripe links, QR bill, and contact details', () => {
    const sitemapCore = readFileSync(join(ROOT, 'sitemap-core.xml'), 'utf8');
    const sitemapCities = readFileSync(join(ROOT, 'sitemap-cities.xml'), 'utf8');
    const locCount = (sitemapCore.match(/<loc>/g) || []).length + (sitemapCities.match(/<loc>/g) || []).length;
    assert.equal((sitemapCities.match(/<loc>/g) || []).length, 432);
    assert.equal(sitemapCore.includes('https://rovgo.ch/partner-werden'), true);
    assert.equal(locCount, 441);
    assert.equal(readFileSync(join(ROOT, 'sitemap-core.xml'), 'utf8'), readFileSync(join(ROOT, 'public/sitemap-core.xml'), 'utf8'));
    assert.equal(readFileSync(join(ROOT, 'partner-werden.html'), 'utf8'), readFileSync(join(ROOT, 'public/partner-werden.html'), 'utf8'));

    const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
    const homepage = readFileSync(join(ROOT, 'rovgo-homepage.js'), 'utf8');
    const liveSurface = `${index}\n${homepage}`;
    assert.match(index, /https:\/\/buy\.stripe\.com\/00w7sKdmP117eaB5HJ9R601/);
    assert.match(liveSurface, /https:\/\/buy\.stripe\.com\/00w7sKdmP117eaB5HJ9R601/);
    assert.match(liveSurface, /https:\/\/buy\.stripe\.com\/9B6eVc2IbcJP4A17PR9R602/);
    assert.match(liveSurface, /https:\/\/buy\.stripe\.com\/fZucN4fuX1172rT4DF9R603/);
    assert.match(liveSurface, /CH11 8080 8006 7340 0966 3/);
    assert.match(liveSurface, /ROVGO, 3427 Utzenstorf, Bern/);
    assert.match(index, /info@rovgo\.ch/);
    assert.match(index, /ca-pub-2223528604263615/);
    assert.match(liveSurface, /f036c348-c42e-4b03-a6ee-b936825f26ad/);
    assert.equal(homepage, readFileSync(join(ROOT, 'public/rovgo-homepage.js'), 'utf8'));
    assert.equal(readFileSync(join(ROOT, 'cacfd2a5091778bde712875d6f581230.txt'), 'utf8').trim(), 'cacfd2a5091778bde712875d6f581230');
    assert.equal(readFileSync(join(ROOT, 'llms.txt'), 'utf8'), readFileSync(join(ROOT, 'public/llms.txt'), 'utf8'));
    assert.equal(readFileSync(join(ROOT, 'openapi.json'), 'utf8'), readFileSync(join(ROOT, 'public/openapi.json'), 'utf8'));
  });
});
