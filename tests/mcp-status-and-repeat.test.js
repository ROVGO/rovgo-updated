import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { ensureSchema } from '../functions/_lib/db.js';
import { sha256Hex } from '../functions/_lib/crypto.js';
import { FEATURED_LOCAL_PATHS, allLocalLandingPaths } from '../functions/_lib/local-pages.js';
import { buildRepeatRequestUrl } from '../functions/_lib/platform.js';
import { onRequestGet as statsGet } from '../functions/.well-known/rovgo-stats.json.js';
import { onRequestGet as bookGet } from '../functions/appointments/book.js';
import { onRequestGet as certGet } from '../functions/api/v1/certificates.js';
import { onRequestPost as reviewsPost } from '../functions/api/v1/reviews.js';
import { onRequestPost as mcpPost, onRequestGet as mcpGet } from '../functions/mcp.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GENERIC_STATUS_ERROR = 'Request not found or verification email does not match';
const CUSTOMER_EMAIL = 'kunde-status@example.com';
const PARTNER_EMAIL = 'partner-secret@example.com';
const PARTNER_PHONE = '0799998877';

function jsonRequest(url, body) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

async function mcpCall(env, name, args) {
  const response = await mcpPost({
    env,
    request: jsonRequest('https://rovgo.ch/mcp', {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args }
    }),
    waitUntil() {}
  });
  return { response, body: await response.json() };
}

async function seedStatusFixture(env) {
  await ensureSchema(env.DB);
  await env.DB.prepare(
    `INSERT INTO requests (
      tracking_id, form_type, sector, postal_code, city, country, customer_name,
      customer_email, customer_phone, description, language, lang, status
    ) VALUES ('10001', 'anfrage', 'K', '3427', 'Utzenstorf', 'CH', 'Lara Beispiel',
      ?, '0791112233', 'Geheime Kundenbeschreibung', 'de', 'de', 'matching')`
  ).bind(CUSTOMER_EMAIL).run();
  await env.DB.prepare(
    `INSERT INTO partners (slug, company_name, email, phone, sector, city, status)
     VALUES ('status-it', 'Secret Partner AG', ?, ?, 'K', 'Utzenstorf', 'active')`
  ).bind(PARTNER_EMAIL, PARTNER_PHONE).run();
  const requestRow = await env.DB.prepare(`SELECT id FROM requests WHERE tracking_id = '10001'`).first();
  const partnerRow = await env.DB.prepare(`SELECT id FROM partners WHERE slug = 'status-it'`).first();
  await env.DB.prepare(
    `INSERT INTO matches (request_id, partner_id, token_hash, status)
     VALUES (?, ?, 'status-match-hash', 'pending')`
  ).bind(requestRow.id, partnerRow.id).run();
  await env.DB.prepare(
    `INSERT INTO appointments (
      order_tracking_id, partner_id, partner_email, customer_name, customer_email, customer_phone,
      customer_address, proposed_slots_json, confirmed_slot, status, booking_token_hash
    ) VALUES ('10001', ?, ?, 'Lara Beispiel', ?, '0791112233', 'Bahnhofstrasse 9',
      '["2026-12-24T09:00:00.000Z"]', '2026-12-24T09:00:00.000Z', 'confirmed', ?)`
  ).bind(partnerRow.id, PARTNER_EMAIL, CUSTOMER_EMAIL, await sha256Hex('repeat-book-token-value')).run();
  await env.DB.prepare(
    `INSERT INTO work_certificates (
      verification_code, order_tracking_id, partner_id, partner_slug, partner_email,
      company_name, customer_name, service_description, completion_date, warranty_months
    ) VALUES ('ROV-LN-ABCDEF', '10001', ?, 'status-it', ?, 'Secret Partner AG',
      'Lara Beispiel', 'IT Support', '2026-12-20', 24)`
  ).bind(partnerRow.id, PARTNER_EMAIL).run();
}

describe('MCP get_request_status', () => {
  it('lists six tools including get_request_status', async () => {
    const listed = await mcpPost({
      env: {},
      request: jsonRequest('https://rovgo.ch/mcp', {
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/list'
      }),
      waitUntil() {}
    });
    const body = await listed.json();
    const names = body.result.tools.map((tool) => tool.name);
    assert.deepEqual(names, [
      'get_platform_info',
      'search_catalog',
      'suggest_request',
      'search_services',
      'create_booking_request',
      'create_instant_request',
      'get_instant_estimate',
      'get_request_status'
    ]);
    assert.equal(names.length, 8);

    const discovery = await mcpGet();
    const discoveryBody = await discovery.json();
    assert.equal(discoveryBody.tools.length, 8);
    assert.equal(discoveryBody.tools[7].name, 'get_request_status');
  });

  it('returns only safe status fields when tracking number and email match', async () => {
    const env = createEnv();
    await seedStatusFixture(env);

    const matched = await mcpCall(env, 'get_request_status', {
      tracking_number: 'ROV-10001',
      customer_email: '  Kunde-Status@Example.COM  '
    });
    const payload = matched.body.result.structuredContent;
    assert.equal(matched.body.result.isError, undefined);
    assert.equal(payload.ok, true);
    assert.equal(payload.tracking_number, '10001');
    assert.equal(payload.status, 'matching');
    assert.equal(payload.sector, 'K');
    assert.equal(payload.city, 'Utzenstorf');
    assert.equal(payload.matched_partners_count, 1);
    assert.equal(payload.appointment_status, 'confirmed');
    assert.equal(payload.certificate_code, 'ROV-LN-ABCDEF');
    assert.equal(
      payload.repeat_request_url,
      'https://rovgo.ch/?sector=K&city=Utzenstorf&lang=de'
    );
    assert.ok(payload.created_at);

    const serialized = JSON.stringify(payload);
    for (const secret of [
      CUSTOMER_EMAIL,
      PARTNER_EMAIL,
      PARTNER_PHONE,
      '0791112233',
      'Lara Beispiel',
      'Geheime Kundenbeschreibung',
      'Bahnhofstrasse 9',
      'Secret Partner AG',
      'status-it'
    ]) {
      assert.equal(serialized.includes(secret), false, secret);
    }
    for (const forbidden of [
      'customer_email',
      'customer_phone',
      'customer_name',
      'description',
      'partner_email',
      'partner_phone',
      'company_name'
    ]) {
      assert.equal(Object.hasOwn(payload, forbidden), false, forbidden);
    }
  });

  it('returns the identical generic error for a wrong email and an unknown tracking number', async () => {
    const env = createEnv();
    await seedStatusFixture(env);

    const wrongEmail = await mcpCall(env, 'get_request_status', {
      tracking_number: '10001',
      customer_email: 'other@example.com'
    });
    const unknown = await mcpCall(env, 'get_request_status', {
      tracking_number: '19999',
      customer_email: CUSTOMER_EMAIL
    });

    assert.equal(wrongEmail.body.result.isError, true);
    assert.equal(unknown.body.result.isError, true);
    assert.equal(wrongEmail.body.result.structuredContent.error, GENERIC_STATUS_ERROR);
    assert.equal(unknown.body.result.structuredContent.error, GENERIC_STATUS_ERROR);
    assert.deepEqual(
      wrongEmail.body.result.structuredContent,
      unknown.body.result.structuredContent
    );
    assert.equal(JSON.stringify(wrongEmail.body.result.structuredContent).includes('10001'), false);
  });

  it('rejects invalid input and handles a missing database cleanly', async () => {
    const env = createEnv();
    await seedStatusFixture(env);

    const invalid = await mcpCall(env, 'get_request_status', {
      tracking_number: '10001',
      customer_email: 'not-an-email'
    });
    assert.equal(invalid.body.result.isError, true);
    assert.match(invalid.body.result.structuredContent.error, /valid customer_email/);

    const missingFields = await mcpCall(env, 'get_request_status', {});
    assert.equal(missingFields.body.result.isError, true);

    const noDb = await mcpCall({}, 'get_request_status', {
      tracking_number: '10001',
      customer_email: CUSTOMER_EMAIL
    });
    assert.equal(noDb.body.result.isError, true);
    assert.equal(noDb.body.result.structuredContent.error, 'Database is unavailable');
  });
});

describe('MCP discovery manifests', () => {
  it('keeps mcp.json files byte-identical with all 8 tools', () => {
    const root = readFileSync(join(ROOT, '.well-known/mcp.json'));
    const published = readFileSync(join(ROOT, 'public/.well-known/mcp.json'));
    assert.equal(Buffer.compare(root, published), 0);
    const mcp = JSON.parse(root.toString('utf8'));
    assert.equal(mcp.tools.length, 8);
    assert.equal(mcp.tools[7].name, 'get_request_status');
    assert.equal(
      readFileSync(join(ROOT, 'openapi.json'), 'utf8'),
      readFileSync(join(ROOT, 'public/openapi.json'), 'utf8')
    );
  });
});

describe('local sitemap count in stats', () => {
  it('returns both local page counts from the single source of truth', async () => {
    const response = await statsGet({ env: {} });
    const body = await response.json();
    assert.equal(body.local_seo_pages_count, 582);
    assert.equal(body.local_seo_pages_count, allLocalLandingPaths().length);
    assert.equal(body.local_sitemap_pages_count, 111);
    assert.equal(body.local_sitemap_pages_count, FEATURED_LOCAL_PATHS.length);
  });
});

describe('repeat request CTA', () => {
  it('sanitizes sector, city, and lang against open redirects and XSS', () => {
    assert.equal(
      buildRepeatRequestUrl({ sector: 'K', city: 'Utzenstorf', lang: 'fr' }),
      'https://rovgo.ch/?sector=K&city=Utzenstorf&lang=fr'
    );
    assert.equal(
      buildRepeatRequestUrl({
        sector: 'https://evil.example',
        city: '"><script>alert(1)</script>',
        lang: 'javascript:alert(1)'
      }),
      'https://rovgo.ch/?lang=de'
    );
    const encoded = buildRepeatRequestUrl({
      sector: 'it',
      city: 'St. Gallen',
      lang: 'de'
    });
    assert.equal(encoded.startsWith('https://rovgo.ch/?'), true);
    assert.equal(encoded.includes('evil'), false);
    assert.match(encoded, /sector=K/);
    assert.match(encoded, /city=St\.(?:\+|%20)Gallen/);
  });

  it('renders the escaped repeat-request link on customer completion pages', async () => {
    const env = createEnv();
    await seedStatusFixture(env);

    const htmlCert = await certGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/certificates?code=ROV-LN-ABCDEF')
    });
    const certHtml = await htmlCert.text();
    assert.equal(htmlCert.status, 200);
    assert.match(certHtml, /Ähnliches Projekt erneut anfragen/);
    assert.match(certHtml, /href="https:\/\/rovgo\.ch\/\?sector=K&amp;city=Utzenstorf&amp;lang=de"/);
    assert.equal(certHtml.includes('<script>'), false);

    const jsonCert = await certGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/certificates?code=ROV-LN-ABCDEF', {
        headers: { Accept: 'application/json' }
      })
    });
    const certBody = await jsonCert.json();
    assert.equal(certBody.repeat_request_url, 'https://rovgo.ch/?sector=K&city=Utzenstorf&lang=de');

    const booked = await bookGet({
      env,
      request: new Request('https://rovgo.ch/appointments/book?token=repeat-book-token-value')
    });
    const bookHtml = await booked.text();
    assert.equal(booked.status, 200);
    assert.match(bookHtml, /bereits bestätigt/);
    assert.match(bookHtml, /Ähnliches Projekt erneut anfragen/);
    assert.match(bookHtml, /href="https:\/\/rovgo\.ch\/\?sector=K&amp;city=Utzenstorf&amp;lang=de"/);

    const review = await reviewsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/reviews', {
        order_tracking_id: '10001',
        partner_slug: 'status-it',
        rating: 5,
        customer_email: CUSTOMER_EMAIL,
        comment: 'Gut'
      })
    });
    const reviewBody = await review.json();
    assert.equal(review.status, 201);
    assert.equal(reviewBody.repeat_request_url, 'https://rovgo.ch/?sector=K&city=Utzenstorf&lang=de');
  });
});
