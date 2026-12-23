import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { classifyRequestText } from '../functions/_lib/classify.js';
import { ensureSchema, resetSchemaCache } from '../functions/_lib/db.js';
import {
  STATIC_CACHE_CONTROL,
  isEdgeCacheableRequest
} from '../functions/_lib/edge-cache.js';
import { persistAndNotify } from '../functions/_lib/intake.js';
import {
  parseLocalLandingSlug,
  renderLocalLandingPage
} from '../functions/_lib/local-pages.js';
import { maybeNotifyLocalIndexNow } from '../functions/_lib/local-indexnow.js';
import {
  claimLeadAfterRegistration,
  publicLeadPreview,
  routeOutreachForRequest,
  unsubscribeByToken
} from '../functions/_lib/outreach.js';
import { registerProvider } from '../functions/_lib/providers.js';
import { submitQuickRequest } from '../functions/_lib/quick-request.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestGet as landingGet } from '../functions/[slug].js';
import { onRequestPost as quickPost } from '../functions/api/v1/quick-request.js';
import { onRequestGet as leadGet } from '../functions/api/v1/outreach/lead.js';
import { onRequestGet as sitemapLocalGet } from '../functions/sitemap-local.xml.js';
import { onRequestGet as unsubscribeGet } from '../functions/unsubscribe.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const originalFetch = globalThis.fetch;
const sentMail = [];
const indexNowCalls = [];

function jsonRequest(url, body) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

beforeEach(() => {
  sentMail.length = 0;
  indexNowCalls.length = 0;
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
      indexNowCalls.push(JSON.parse(options.body || '{}'));
      return new Response('{}', { status: 200 });
    }
    return originalFetch(url, options);
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('static fallbacks and legal owner', () => {
  it('keeps German payment-modal fallbacks and a literal crawler-visible contact address', () => {
    const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
    assert.match(index, /29 CHF \/ Monat/);
    assert.match(index, /Faire globale Stufen: 29 \/ 14 \/ 7 CHF je nach Land/);
    assert.match(index, /Fragen\? Erreichen Sie uns unter/);
    assert.match(index, /Jetzt mit Stripe \/ TWINT bezahlen/);
    assert.match(index, /<!--email_off-->[\s\S]*info@rovgo\.ch[\s\S]*<!--\/email_off-->/);
    assert.match(index, /Sofort anfragen/);
    assert.match(index, /id="quickRequestForm"/);
  });

  it('replaces every legal placeholder with the Swiss company details', () => {
    for (const file of ['agb.html', 'impressum.html', 'datenschutz.html']) {
      const html = readFileSync(join(ROOT, file), 'utf8');
      assert.equal(html.includes('[wird nachgetragen]'), false, file);
      assert.match(html, /ROVGO, 3427 Utzenstorf, Bern, Schweiz/);
      assert.equal(html, readFileSync(join(ROOT, 'public', file), 'utf8'));
    }
    const homepage = readFileSync(join(ROOT, 'rovgo-homepage.js'), 'utf8');
    assert.equal(homepage.includes('ownerName: "[wird nachgetragen]"'), false);
    assert.match(homepage, /ownerName: "ROVGO, 3427 Utzenstorf, Bern, Schweiz"/);
    assert.match(homepage, /info\.ownerName && info\.ownerName !== "\[wird nachgetragen\]"/);
  });
});

describe('quick request classification and saving', () => {
  it('classifies sector and Swiss city from a one-line request', () => {
    const cleaning = classifyRequestText('Wohnungsreinigung in Bern bitte diese Woche');
    assert.equal(cleaning.sector, 'O');
    assert.equal(cleaning.city, 'Bern');
    assert.equal(cleaning.canton, 'BE');

    const move = classifyRequestText('Umzug von Utzenstorf nach Solothurn');
    assert.equal(move.sector, 'H');
    assert.equal(['Utzenstorf', 'Solothurn'].includes(move.city), true);

    const fallback = classifyRequestText('Bitte um Hilfe bei einem individuellen Projekt');
    assert.equal(fallback.sector, 'ROVGO');
    assert.equal(fallback.fallback, true);
  });

  it('saves a classified quick request and still stores uncertain requests', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const created = await submitQuickRequest(env, {
      description: 'Reinigung in Bern',
      customer_email: 'quick@example.com',
      consent: true
    });
    assert.equal(created.ok, true);
    assert.equal(created.body.sector, 'O');
    assert.equal(created.body.city, 'Bern');
    assert.equal(created.body.stored, true);
    assert.ok(Number(created.body.tracking_id) >= 10001);

    const uncertain = await submitQuickRequest(env, {
      description: 'Bitte um Hilfe bei einem individuellen Projekt',
      customer_phone: '+41 79 111 22 33',
      consent: true
    });
    assert.equal(uncertain.ok, true);
    assert.equal(uncertain.body.stored, true);
    assert.equal(uncertain.body.classification_fallback, true);

    const row = env.DB.sqlite.prepare(
      `SELECT sector, city, customer_email, description FROM requests WHERE tracking_id = ?`
    ).get(created.body.tracking_id);
    assert.equal(row.sector, 'O');
    assert.equal(row.city, 'Bern');
    resetSchemaCache(env.DB);
  });

  it('honours honeypot, duplicate, and the quick-request endpoint', async () => {
    const env = createEnv();
    const honeypot = await quickPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/quick-request', {
        description: 'Maler in Thun',
        customer_email: 'bot@example.com',
        website: 'https://spam.example',
        consent: true
      }),
      waitUntil() {}
    });
    assert.equal(honeypot.status, 200);
    const ignored = await honeypot.json();
    assert.equal(ignored.ignored, true);

    const first = await quickPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/quick-request', {
        description: 'Maler in Thun',
        customer_email: 'paint@example.com',
        consent: true
      }),
      waitUntil() {}
    });
    const firstBody = await first.json();
    const second = await quickPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/quick-request', {
        description: 'Maler in Thun',
        customer_email: 'paint@example.com',
        consent: true
      }),
      waitUntil() {}
    });
    const secondBody = await second.json();
    assert.equal(secondBody.duplicate, true);
    assert.equal(secondBody.tracking_id, firstBody.tracking_id);
  });
});

describe('dual routing, outreach privacy, unsubscribe, and lead access', () => {
  async function seedLead(db, lead) {
    db.sqlite.prepare(
      `INSERT INTO outreach_leads (company_name, email, sector, postal_code, city, canton, lawful_basis, unsubscribed)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      lead.company_name,
      lead.email,
      lead.sector || 'O',
      lead.postal_code || '3000',
      lead.city || 'Bern',
      lead.canton || 'BE',
      lead.lawful_basis || '',
      lead.unsubscribed || 0
    );
  }

  it('emails registered companies with request details and keeps outreach emails free of customer PII', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    env.DB.sqlite.prepare(
      `INSERT INTO partners (slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country, tier, status)
       VALUES ('bern-clean', 'Bern Clean AG', 'Bern Clean AG', 'partner@example.com', '', 'O', '3000', 'Bern', 'BE', 'CH', 'free', 'active')`
    ).run();
    await seedLead(env.DB, {
      company_name: 'Opt In Clean',
      email: 'optin@example.com',
      lawful_basis: 'opt_in'
    });
    await seedLead(env.DB, {
      company_name: 'No Basis Clean',
      email: 'nobasis@example.com',
      lawful_basis: ''
    });

    const created = await persistAndNotify(env, {
      form_type: 'anfrage',
      sector: 'O',
      postal_code: '3000',
      city: 'Bern',
      canton: 'BE',
      country: 'CH',
      customer_name: 'Lara Muster',
      customer_email: 'lara@example.com',
      customer_phone: '+41 79 000 00 00',
      language: 'de',
      description: 'Wohnungsreinigung in Bern',
      source: 'test',
      status: 'received'
    });
    assert.equal(created.stored, true);

    const partnerMail = sentMail.find((mail) => (mail.to || []).some((item) => item.email === 'partner@example.com'));
    assert.ok(partnerMail);
    assert.match(partnerMail.htmlContent, /lara@example.com/);

    const outreachMail = sentMail.find((mail) => (mail.to || []).some((item) => item.email === 'optin@example.com'));
    assert.ok(outreachMail);
    assert.equal(outreachMail.htmlContent.includes('lara@example.com'), false);
    assert.equal(outreachMail.htmlContent.includes('Lara Muster'), false);
    assert.equal(outreachMail.htmlContent.includes('+41 79 000 00 00'), false);
    assert.match(outreachMail.htmlContent, /Bern/);
    assert.match(outreachMail.htmlContent, /partner-werden\?lead_id=/);
    assert.match(outreachMail.htmlContent, /Unsubscribe|Abmelden/);
    assert.ok(outreachMail.headers['List-Unsubscribe']);

    const skipped = env.DB.sqlite.prepare(
      `SELECT skip_reason, status FROM outreach_deliveries d
       JOIN outreach_leads l ON l.id = d.outreach_lead_id
       WHERE l.email = ?`
    ).get('nobasis@example.com');
    assert.equal(skipped.status, 'skipped');
    assert.equal(skipped.skip_reason, 'missing_lawful_basis');
    assert.equal(sentMail.some((mail) => (mail.to || []).some((item) => item.email === 'nobasis@example.com')), false);
  });

  it('does not duplicate outreach emails on retry and permanently unsubscribes', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedLead(env.DB, {
      company_name: 'Retry Clean',
      email: 'retry@example.com',
      lawful_basis: 'existing_relationship'
    });
    const request = {
      id: 1,
      tracking_id: '10001',
      sector: 'O',
      postal_code: '3000',
      city: 'Bern',
      canton: 'BE',
      customer_name: 'Hidden Customer',
      customer_email: 'hidden-customer@example.com',
      customer_phone: '+41 79 999 99 99',
      description: 'Reinigung'
    };
    env.DB.sqlite.prepare(
      `INSERT INTO requests (id, tracking_id, customer_name, customer_email, customer_phone, category, city, description, sector, postal_code, canton, status)
       VALUES (1, '10001', 'Hidden Customer', 'hidden-customer@example.com', '+41 79 999 99 99', 'O', 'Bern', 'Reinigung', 'O', '3000', 'BE', 'received')`
    ).run();

    await routeOutreachForRequest(env, request);
    const firstCount = sentMail.filter((mail) => (mail.to || []).some((item) => item.email === 'retry@example.com')).length;
    await routeOutreachForRequest(env, request);
    const secondCount = sentMail.filter((mail) => (mail.to || []).some((item) => item.email === 'retry@example.com')).length;
    assert.equal(firstCount, 1);
    assert.equal(secondCount, 1);

    const mail = sentMail.find((item) => (item.to || []).some((entry) => entry.email === 'retry@example.com'));
    const tokenMatch = mail.textContent.match(/unsubscribe\?token=([^\s]+)/);
    assert.ok(tokenMatch);
    const unsub = await unsubscribeGet({
      env,
      request: new Request(`https://rovgo.ch/unsubscribe?token=${tokenMatch[1]}`)
    });
    assert.equal(unsub.status, 200);
    const suppressed = env.DB.sqlite.prepare(`SELECT email FROM outreach_suppressions WHERE email = ?`).get('retry@example.com');
    assert.equal(suppressed.email, 'retry@example.com');
    const lead = env.DB.sqlite.prepare(`SELECT unsubscribed FROM outreach_leads WHERE email = ?`).get('retry@example.com');
    assert.equal(Number(lead.unsubscribed), 1);
  });

  it('releases customer details only to the invited company after registration', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedLead(env.DB, {
      company_name: 'Invite Clean',
      email: 'invite@example.com',
      lawful_basis: 'opt_in'
    });
    env.DB.sqlite.prepare(
      `INSERT INTO requests (id, tracking_id, customer_name, customer_email, customer_phone, category, city, description, sector, postal_code, canton, status)
       VALUES (7, '10007', 'Nora Beispiel', 'nora@example.com', '+41 79 123 45 67', 'O', 'Bern', 'Reinigung in Bern', 'O', '3000', 'BE', 'received')`
    ).run();
    await routeOutreachForRequest(env, {
      id: 7,
      sector: 'O',
      postal_code: '3000',
      city: 'Bern',
      canton: 'BE'
    });
    const mail = sentMail.find((item) => (item.to || []).some((entry) => entry.email === 'invite@example.com'));
    const leadMatch = mail.textContent.match(/lead_id=([^\s]+)/);
    assert.ok(leadMatch);
    const leadId = decodeURIComponent(leadMatch[1]);

    const preview = await leadGet({
      env,
      request: new Request(`https://rovgo.ch/api/v1/outreach/lead?lead_id=${encodeURIComponent(leadId)}`)
    });
    const previewBody = await preview.json();
    assert.equal(preview.status, 200);
    assert.equal(previewBody.preview.customer_details_available, false);
    assert.equal(JSON.stringify(previewBody).includes('nora@example.com'), false);

    const stranger = await registerProvider(env, {
      company_name: 'Other GmbH',
      email: 'other@example.com',
      phone: '+41 79 000 00 01',
      sector: 'O',
      city: 'Bern',
      postal_code: '3000',
      consent: true,
      lead_id: leadId
    });
    assert.equal(stranger.status, 201);
    assert.equal(Boolean(stranger.body.lead_claimed), false);

    const invited = await registerProvider(env, {
      company_name: 'Invite Clean',
      email: 'invite@example.com',
      phone: '+41 79 000 00 02',
      sector: 'O',
      city: 'Bern',
      postal_code: '3000',
      consent: true,
      lead_id: leadId
    });
    assert.equal(invited.status, 201);
    assert.equal(invited.body.lead_claimed, true);
    assert.equal(invited.body.lead_request.customer_email, 'nora@example.com');

    const invitedPartner = env.DB.sqlite.prepare(`SELECT id FROM partners WHERE email = ?`).get('invite@example.com');
    const claimed = await claimLeadAfterRegistration(env, {
      token: leadId,
      email: 'invite@example.com',
      partnerId: invitedPartner.id
    });
    assert.equal(claimed.ok, true);

    const publicAgain = await publicLeadPreview(env, leadId);
    assert.equal(publicAgain.preview.customer_details_available, false);
  });
});

describe('local landing pages, sitemap, cache, and IndexNow', () => {
  it('serves real HTML for curated combinations and 404s invalid ones', async () => {
    const env = createEnv();
    const pending = [];
    const ok = await landingGet({
      env,
      params: { slug: 'reinigung-bern' },
      request: new Request('https://rovgo.ch/reinigung-bern'),
      next: async () => new Response('homepage', { status: 200 }),
      waitUntil(promise) { pending.push(Promise.resolve(promise)); }
    });
    await Promise.all(pending);
    const html = await ok.text();
    assert.equal(ok.status, 200);
    assert.match(html, /<title>Reinigung in Bern \| ROVGO<\/title>/);
    assert.match(html, /rel="canonical" href="https:\/\/rovgo.ch\/reinigung-bern"/);
    assert.match(html, /0% Provision/);
    assert.match(html, /Sofort anfragen/);
    assert.match(html, /application\/ld\+json/);
    assert.equal(html.includes('Jede Branche. Jeder Beruf.'), false);

    const missing = await landingGet({
      env,
      params: { slug: 'reinigung-atlantis' },
      request: new Request('https://rovgo.ch/reinigung-atlantis'),
      next: async () => new Response('homepage', { status: 200 }),
      waitUntil() {}
    });
    assert.equal(missing.status, 404);

    const passthrough = await landingGet({
      env,
      params: { slug: 'agb' },
      request: new Request('https://rovgo.ch/agb'),
      next: async () => new Response('agb-page', { status: 200 }),
      waitUntil() {}
    });
    assert.equal(await passthrough.text(), 'agb-page');
  });

  it('lists featured local URLs in the sitemap index and llms.txt', async () => {
    const sitemap = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8');
    assert.match(sitemap, /sitemap-core\.xml/);
    assert.match(sitemap, /sitemap-cities\.xml/);
    assert.match(sitemap, /sitemap-local\.xml/);
    const pending = [];
    const local = await sitemapLocalGet({
      env: createEnv(),
      waitUntil(promise) { pending.push(Promise.resolve(promise)); }
    });
    await Promise.all(pending);
    const xml = await local.text();
    assert.match(xml, /https:\/\/rovgo.ch\/reinigung-bern/);
    assert.match(xml, /https:\/\/rovgo.ch\/handwerker-solothurn/);
    assert.match(xml, /https:\/\/rovgo.ch\/umzug-utzenstorf/);
    const llms = readFileSync(join(ROOT, 'llms.txt'), 'utf8');
    assert.match(llms, /https:\/\/rovgo.ch\/reinigung-bern/);
    assert.equal(llms, readFileSync(join(ROOT, 'public/llms.txt'), 'utf8'));
  });

  it('uses the static edge-cache policy for local landing pages', async () => {
    assert.equal(isEdgeCacheableRequest(new Request('https://rovgo.ch/reinigung-bern')), true);
    const response = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/reinigung-bern'),
      next: async () => new Response(renderLocalLandingPage(parseLocalLandingSlug('reinigung-bern')), {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      })
    });
    assert.equal(response.headers.get('Cache-Control'), STATIC_CACHE_CONTROL);
    const api = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/api/v1/quick-request'),
      next: async () => new Response('{}', { status: 200 })
    });
    assert.equal(api.headers.get('Cache-Control'), 'no-store');
  });

  it('notifies IndexNow about local URLs once without an admin key', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    indexNowCalls.length = 0;
    const first = await maybeNotifyLocalIndexNow(env);
    assert.equal(first.ok, true);
    assert.equal(indexNowCalls.length, 1);
    assert.equal(indexNowCalls[0].urlList.includes('https://rovgo.ch/reinigung-bern'), true);
    const second = await maybeNotifyLocalIndexNow(env);
    assert.equal(second.skipped, true);
    assert.equal(indexNowCalls.length, 1);
  });
});
