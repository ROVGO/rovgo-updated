import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { processStripeEvent } from '../functions/_lib/billing.js';
import {
  ensureSchema,
  insertRequest,
  resetSchemaCache,
  searchActivePartners
} from '../functions/_lib/db.js';
import { LANGUAGES } from '../functions/_lib/platform.js';
import { onRequestGet as verifyGet, onRequestPost as verifyPost } from '../functions/api/v1/ecosystem/verify.js';
import { onRequestPost as mcpPost } from '../functions/mcp.js';
import { createEnv, createMemoryD1 } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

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

describe('live rovgo-db schema compatibility', () => {
  it('migrates the pre-existing requests and providers tables without dropping them', async () => {
    const db = createLiveRovgoDb();
    const beforeRequests = db.sqlite.prepare(`SELECT COUNT(*) AS total FROM requests`).get();
    const beforeProviders = db.sqlite.prepare(`SELECT COUNT(*) AS total FROM providers`).get();
    assert.equal(Number(beforeRequests.total), 1);
    assert.equal(Number(beforeProviders.total), 1);

    const migrated = await ensureSchema(db);
    assert.equal(migrated.ok, true);

    const requestCols = db.sqlite.prepare(`PRAGMA table_info(requests)`).all().map((row) => row.name);
    for (const column of ['id', 'customer_name', 'customer_email', 'customer_phone', 'category', 'city', 'description', 'status', 'created_at', 'tracking_id', 'sector', 'postal_code', 'source_platform']) {
      assert.equal(requestCols.includes(column), true, `requests missing ${column}`);
    }

    const providerCols = db.sqlite.prepare(`PRAGMA table_info(providers)`).all().map((row) => row.name);
    for (const column of ['id', 'company_name', 'email', 'phone', 'category', 'city', 'country', 'is_founding_member', 'created_at', 'sector', 'status', 'tier', 'source_platform']) {
      assert.equal(providerCols.includes(column), true, `providers missing ${column}`);
    }

    const preservedRequest = db.sqlite.prepare(`SELECT customer_email, category, city FROM requests WHERE id = 1`).get();
    assert.equal(preservedRequest.customer_email, 'live-customer@example.com');
    assert.equal(preservedRequest.category, 'IT');
    const preservedProvider = db.sqlite.prepare(`SELECT email, category FROM providers WHERE id = 1`).get();
    assert.equal(preservedProvider.email, 'provider@example.com');
    assert.equal(preservedProvider.category, 'IT');

    const env = createEnv({ DB: db });
    const search = await searchActivePartners(env, { sector: 'IT', city: 'Utzenstorf', limit: 10 });
    assert.equal(search.db_ready, true);
    assert.equal(search.partners.length >= 1, true);
    assert.equal(search.partners[0].company_name, 'Utzenstorf IT GmbH');

    const inserted = await insertRequest(env, {
      sector: 'IT',
      postal_code: '3427',
      city: '',
      customer_name: 'Nora Beispiel',
      customer_email: 'nora@example.com',
      description: 'Need IT support in Utzenstorf',
      language: 'de',
      source: 'test'
    });
    assert.equal(inserted.stored, true);
    assert.equal(inserted.db_ready, true);

    const stored = db.sqlite.prepare(
      `SELECT category, city, description, tracking_id, sector FROM requests WHERE customer_email = ?`
    ).get('nora@example.com');
    assert.equal(stored.category, 'IT');
    assert.equal(stored.city, '3427');
    assert.equal(stored.description, 'Need IT support in Utzenstorf');
    assert.ok(stored.tracking_id);

    const mcp = await mcpPost({
      env,
      request: new Request('https://rovgo.ch/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'search_services', arguments: { sector: 'IT', city: 'Utzenstorf' } }
        })
      })
    });
    const mcpBody = await mcp.json();
    assert.equal(mcpBody.result.structuredContent.db_ready, true);

    resetSchemaCache(db);
  });

  it('records Stripe source_platform rovgo from client_reference_id', async () => {
    const env = createEnv();
    const result = await processStripeEvent(env, {
      id: 'evt_source_platform_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_source_1',
          customer: 'cus_source_1',
          client_reference_id: 'rovgo',
          amount_total: 2900,
          currency: 'chf',
          payment_method_types: ['card'],
          customer_details: { email: 'source@example.com', name: 'Source Partner' },
          metadata: { sector: 'IT', city: 'Utzenstorf', country: 'CH' }
        }
      }
    });
    assert.equal(result.ok, true);
    const partner = await env.DB.prepare(`SELECT source_platform, referral_code FROM partners WHERE email = ?`)
      .bind('source@example.com')
      .first();
    assert.equal(partner.source_platform, 'rovgo');
    assert.notEqual(partner.referral_code, 'rovgo');
    const provider = await env.DB.prepare(`SELECT source_platform, category FROM providers WHERE email = ?`)
      .bind('source@example.com')
      .first();
    assert.equal(provider.source_platform, 'rovgo');
    const subscription = await env.DB.prepare(`SELECT source_platform, status FROM subscriptions WHERE email = ?`)
      .bind('source@example.com')
      .first();
    assert.equal(subscription.source_platform, 'rovgo');
    assert.equal(subscription.status, 'active');
  });
});

describe('ecosystem verify and discovery files', () => {
  it('returns discovery metadata and verifies a live provider without leaking PII', async () => {
    const docs = await verifyGet();
    const discovery = await docs.json();
    assert.equal(discovery.ok, true);
    assert.deepEqual(discovery.accepted_fields, ['email', 'ecosystem_user_id']);

    const db = createLiveRovgoDb();
    const env = createEnv({ DB: db });
    const response = await verifyPost({
      env,
      request: new Request('https://rovgo.ch/api/v1/ecosystem/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'provider@example.com', requesting_platform: 'rovgo' })
      })
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.db_ready, true);
    assert.equal(body.verified, true);
    assert.equal(body.account_type, 'provider');
    assert.equal(body.is_founding_member, true);
    assert.equal(body.source_platform, 'rovgo');
    assert.equal('phone' in body, false);
    assert.equal('description' in body, false);

    const locked = createEnv({ DB: createLiveRovgoDb(), ECOSYSTEM_API_KEY: 'secret-ecosystem-key' });
    const denied = await verifyPost({
      env: locked,
      request: new Request('https://rovgo.ch/api/v1/ecosystem/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'provider@example.com' })
      })
    });
    assert.equal(denied.status, 401);

    const allowed = await verifyPost({
      env: locked,
      request: new Request('https://rovgo.ch/api/v1/ecosystem/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer secret-ecosystem-key'
        },
        body: JSON.stringify({ email: 'provider@example.com' })
      })
    });
    const allowedBody = await allowed.json();
    assert.equal(allowed.status, 200);
    assert.equal(allowedBody.verified, true);
  });

  it('keeps MCP discovery, OpenAPI, llms.txt, and JSON-LD in parity', () => {
    const mcp = JSON.parse(readFileSync(join(ROOT, '.well-known/mcp.json'), 'utf8'));
    assert.equal(mcp.endpoint, 'https://rovgo.ch/mcp');
    assert.deepEqual(mcp.tools.map((tool) => tool.name), [
      'get_platform_info',
      'search_catalog',
      'suggest_request',
      'search_services',
      'create_booking_request',
      'create_instant_request',
      'get_instant_estimate',
      'get_request_status'
    ]);
    assert.equal(readFileSync(join(ROOT, '.well-known/mcp.json'), 'utf8'), readFileSync(join(ROOT, 'public/.well-known/mcp.json'), 'utf8'));
    assert.equal(readFileSync(join(ROOT, 'llms.txt'), 'utf8'), readFileSync(join(ROOT, 'public/llms.txt'), 'utf8'));
    assert.equal(readFileSync(join(ROOT, 'openapi.json'), 'utf8'), readFileSync(join(ROOT, 'public/openapi.json'), 'utf8'));
    assert.equal(
      readFileSync(join(ROOT, '.well-known/rovgo-ecosystem.json'), 'utf8'),
      readFileSync(join(ROOT, 'public/.well-known/rovgo-ecosystem.json'), 'utf8')
    );
    assert.match(readFileSync(join(ROOT, 'llms.txt'), 'utf8'), /\/\.well-known\/mcp\.json/);
    assert.match(readFileSync(join(ROOT, 'llms.txt'), 'utf8'), /\/api\/v1\/ecosystem\/verify/);
    const openapi = JSON.parse(readFileSync(join(ROOT, 'openapi.json'), 'utf8'));
    assert.ok(openapi.paths['/.well-known/mcp.json']);
    assert.ok(openapi.paths['/api/v1/ecosystem/verify']);
    const ecosystem = JSON.parse(readFileSync(join(ROOT, '.well-known/rovgo-ecosystem.json'), 'utf8'));
    assert.equal(ecosystem.machine_endpoints.mcp_discovery, 'https://rovgo.ch/.well-known/mcp.json');
    assert.equal(ecosystem.machine_endpoints.ecosystem_verify_api, 'https://rovgo.ch/api/v1/ecosystem/verify');

    const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
    const homepage = readFileSync(join(ROOT, 'rovgo-homepage.js'), 'utf8');
    assert.match(index, /"@type": "Organization"/);
    assert.match(index, /"@type": "Service"/);
    assert.match(index, /"@type": "FAQPage"/);
    assert.match(index, /0% Provision im Abo oder 5% pro Auftrag ohne Abo/);
    assert.match(index, /CHF 14\.90/);
    assert.match(index, /CHF 29/);
    assert.match(index, /nDSG/);
    assert.match(`${index}\n${homepage}`, /client_reference_id/);
    assert.equal((index.match(/"@type": "Organization"/g) || []).length, 1);
  });

  it('renders payment modal strings for all 20 languages', async () => {
    const source = readFileSync(join(ROOT, 'i18n.js'), 'utf8');
    const sandbox = { window: {} };
    const loader = new Function('window', `${source}; return window.ROVGO_I18N;`);
    const i18n = loader(sandbox.window);
    const keys = ['geoPriceMonth', 'geoTiersSummary', 'paymentModalContact', 'paymentCtaLive'];
    assert.equal(LANGUAGES.length, 20);
    for (const lang of LANGUAGES) {
      assert.ok(i18n[lang], `missing language ${lang}`);
      for (const key of keys) {
        const value = i18n[lang][key];
        assert.equal(typeof value, 'string', `${lang}.${key} missing`);
        assert.notEqual(value, key);
        assert.equal(value.includes(key), false);
      }
      assert.match(i18n[lang].geoTiersSummary, /29/);
      assert.match(i18n[lang].geoTiersSummary, /14/);
      assert.match(i18n[lang].geoTiersSummary, /7/);
    }
  });
});
