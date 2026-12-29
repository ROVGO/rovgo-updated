import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { ensureSchema, resetSchemaCache } from '../functions/_lib/db.js';
import { rankPartnersByProximity } from '../functions/_lib/geo.js';
import { isValidSwissIban } from '../functions/_lib/iban.js';
import { encodeQrModules, qrHasFinderPatterns } from '../functions/_lib/qrcode.js';
import { sha256Hex } from '../functions/_lib/crypto.js';
import { splitMilestoneAmounts } from '../functions/_lib/swiss-qr-bill.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestGet as bingGet } from '../functions/BingSiteAuth.xml.js';
import { onRequestGet as portalGet } from '../functions/partner/portal.js';
import { onRequestPost as requestLinkPost } from '../functions/api/v1/partner/auth/request-link.js';
import { onRequestGet as verifyGet, onRequestPost as verifyPost } from '../functions/api/v1/partner/auth/verify.js';
import { onRequestPost as logoutPost } from '../functions/api/v1/partner/auth/logout.js';
import { onRequestGet as meGet } from '../functions/api/v1/partner/me.js';
import { onRequestPatch as profilePatch } from '../functions/api/v1/partner/profile.js';
import { onRequestPost as qrPost } from '../functions/api/v1/invoices/generate-qr.js';
import { onRequestGet as flyerGet } from '../functions/api/v1/partner/qr-flyer.js';
import { onRequestPost as certPost } from '../functions/api/v1/partner/certificates.js';
import { onRequestGet as certGet } from '../functions/api/v1/certificates.js';
import { onRequestGet as reviewsGet, onRequestPost as reviewsPost } from '../functions/api/v1/reviews.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BING_XML = `<?xml version="1.0"?>
<users>
	<user>2A8FB52AA7B700126FCED928B83D4268</user>
</users>
`;
const PARTNER_IBAN = 'CH9300762011623852957';
const originalFetch = globalThis.fetch;
const sentMail = [];

function jsonRequest(url, body, headers = {}) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

async function seedPartner(db, partner) {
  await ensureSchema(db);
  await db.prepare(
    `INSERT INTO partners (
      slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country, status, iban, street
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CH', 'active', ?, ?)`
  ).bind(
    partner.slug,
    partner.company_name,
    partner.contact_name || partner.company_name,
    partner.email,
    partner.phone || '',
    partner.sector || 'K',
    partner.postal_code || '3427',
    partner.city || 'Utzenstorf',
    partner.canton || 'BE',
    partner.iban || PARTNER_IBAN,
    partner.street || 'Bahnhofstrasse 1'
  ).run();
  return db.prepare(`SELECT * FROM partners WHERE email = ?`).bind(partner.email).first();
}

async function seedRequest(db, request) {
  await db.prepare(
    `INSERT INTO requests (
      tracking_id, form_type, sector, postal_code, city, country, customer_name, customer_email, description, status
    ) VALUES (?, 'anfrage', 'K', '3427', 'Utzenstorf', 'CH', ?, ?, 'Need IT support', 'received')`
  ).bind(request.tracking_id, request.customer_name, request.customer_email).run();
}

function cookieFrom(response) {
  return response.headers.get('Set-Cookie') || '';
}

async function loginPartner(env, email) {
  const requested = await requestLinkPost({
    env,
    request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/request-link', { email })
  });
  assert.equal(requested.status, 200);
  const mail = sentMail.find((item) => (item.to || []).some((entry) => String(entry.email).toLowerCase() === String(email).toLowerCase()));
  assert.ok(mail, 'magic link email missing');
  const tokenMatch = String(mail.textContent).match(/token=([^\s]+)/);
  assert.ok(tokenMatch);
  const token = decodeURIComponent(tokenMatch[1]);
  const verified = await verifyPost({
    env,
    request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/verify', { token })
  });
  return { token, verified, cookie: cookieFrom(verified) };
}

beforeEach(() => {
  sentMail.length = 0;
  globalThis.__rovgoRateLimitStore = new Map();
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('api.brevo.com')) {
      sentMail.push(JSON.parse(options.body || '{}'));
      return new Response(JSON.stringify({ messageId: `msg_${sentMail.length}` }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return originalFetch(url, options);
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('Bing Webmaster Tools verification', () => {
  it('serves the exact BingSiteAuth.xml payload and msvalidate meta tag', async () => {
    assert.equal(readFileSync(join(ROOT, 'BingSiteAuth.xml'), 'utf8'), BING_XML);
    assert.equal(readFileSync(join(ROOT, 'public/BingSiteAuth.xml'), 'utf8'), BING_XML);
    const response = await bingGet();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/xml; charset=utf-8');
    assert.equal(await response.text(), BING_XML);
    const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
    assert.match(index, /<meta name="msvalidate.01" content="2A8FB52AA7B700126FCED928B83D4268" \/>/);
    const redirects = readFileSync(join(ROOT, '_redirects'), 'utf8');
    assert.match(redirects, /\/BingSiteAuth\.xml \/BingSiteAuth\.xml 200/);
    assert.equal(redirects, readFileSync(join(ROOT, 'public/_redirects'), 'utf8'));
  });
});

describe('partner magic link portal', () => {
  it('never enumerates emails and stores only a hashed single-use token', async () => {
    const env = createEnv();
    await seedPartner(env.DB, {
      slug: 'alpha-it',
      company_name: 'Alpha IT',
      email: 'Alpha@Example.com'
    });

    const unknown = await requestLinkPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/request-link', { email: 'nobody@example.com' })
    });
    const known = await requestLinkPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/request-link', { email: 'alpha@example.com' })
    });
    const unknownBody = await unknown.json();
    const knownBody = await known.json();
    assert.equal(unknown.status, 200);
    assert.equal(known.status, 200);
    assert.equal(unknownBody.message, knownBody.message);
    assert.equal(unknownBody.message, 'If an account exists for this email, a sign-in link has been sent.');
    assert.equal(sentMail.length, 1);

    const token = decodeURIComponent(sentMail[0].textContent.match(/token=([^\s]+)/)[1]);
    const stored = await env.DB.prepare(`SELECT token_hash, used_at FROM partner_magic_links`).first();
    assert.equal(stored.token_hash, await sha256Hex(token));
    assert.equal(stored.token_hash.includes(token), false);
    assert.equal(stored.used_at, null);

    const prefetch = await portalGet();
    assert.equal(prefetch.status, 200);
    assert.equal(prefetch.headers.get('Cache-Control'), 'no-store');
    assert.equal(prefetch.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    const stillUnused = await env.DB.prepare(`SELECT used_at FROM partner_magic_links`).first();
    assert.equal(stillUnused.used_at, null);

    const getVerify = await verifyGet();
    assert.equal(getVerify.status, 405);
    const unusedAfterGet = await env.DB.prepare(`SELECT used_at FROM partner_magic_links`).first();
    assert.equal(unusedAfterGet.used_at, null);
  });

  it('exchanges the token via POST, sets a secure cookie, and rejects replay or expiry', async () => {
    const env = createEnv();
    await seedPartner(env.DB, {
      slug: 'beta-it',
      company_name: 'Beta IT',
      email: 'beta@example.com'
    });
    const { token, verified, cookie } = await loginPartner(env, 'beta@example.com');
    assert.equal(verified.status, 200);
    assert.match(cookie, /rovgo_partner_session=/);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Max-Age=604800/);

    const replay = await verifyPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/verify', { token })
    });
    assert.equal(replay.status, 401);

    await requestLinkPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/request-link', { email: 'beta@example.com' })
    });
    const expiredToken = decodeURIComponent(sentMail.at(-1).textContent.match(/token=([^\s]+)/)[1]);
    await env.DB.prepare(`UPDATE partner_magic_links SET expires_at = '2000-01-01 00:00:00' WHERE token_hash = ?`)
      .bind(await sha256Hex(expiredToken))
      .run();
    const expired = await verifyPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/verify', { token: expiredToken })
    });
    assert.equal(expired.status, 401);

    const missingSecret = createEnv({ MATCH_TOKEN_SECRET: '', PARTNER_SESSION_SECRET: '' });
    await seedPartner(missingSecret.DB, {
      slug: 'gamma-it',
      company_name: 'Gamma IT',
      email: 'gamma@example.com'
    });
    await requestLinkPost({
      env: missingSecret,
      request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/request-link', { email: 'gamma@example.com' })
    });
    const gammaToken = decodeURIComponent(sentMail.at(-1).textContent.match(/token=([^\s]+)/)[1]);
    const closed = await verifyPost({
      env: missingSecret,
      request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/verify', { token: gammaToken })
    });
    assert.equal(closed.status, 503);
  });

  it('enforces partner ownership on profile reads and writes', async () => {
    const env = createEnv();
    const partnerA = await seedPartner(env.DB, {
      slug: 'owner-a',
      company_name: 'Owner A',
      email: 'a@example.com'
    });
    const partnerB = await seedPartner(env.DB, {
      slug: 'owner-b',
      company_name: 'Owner B',
      email: 'b@example.com'
    });
    const loginA = await loginPartner(env, 'a@example.com');
    const cookie = loginA.cookie.split(';')[0];

    const me = await meGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/partner/me', { headers: { Cookie: cookie } })
    });
    const meBody = await me.json();
    assert.equal(me.status, 200);
    assert.equal(me.headers.get('Cache-Control'), 'no-store');
    assert.equal(meBody.partner.id, partnerA.id);
    assert.notEqual(meBody.partner.id, partnerB.id);

    const forbidden = await profilePatch({
      env,
      request: new Request('https://rovgo.ch/api/v1/partner/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ partner_id: partnerB.id, company_name: 'Hacked' })
      })
    });
    assert.equal(forbidden.status, 403);
    const untouched = await env.DB.prepare(`SELECT company_name FROM partners WHERE id = ?`).bind(partnerB.id).first();
    assert.equal(untouched.company_name, 'Owner B');

    const updated = await profilePatch({
      env,
      request: new Request('https://rovgo.ch/api/v1/partner/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ company_name: 'Owner A GmbH', iban: PARTNER_IBAN, city: 'Bern', postal_code: '3000' })
      })
    });
    assert.equal(updated.status, 200);
    const logout = await logoutPost();
    assert.match(cookieFrom(logout), /Max-Age=0/);
    resetSchemaCache(env.DB);
  });
});

describe('Swiss QR-Rechnung generator', () => {
  it('validates IBANs, builds SPC v0200, and splits 30/70 to the exact cent', async () => {
    assert.equal(isValidSwissIban(PARTNER_IBAN), true);
    assert.equal(isValidSwissIban('CH00 0000 0000 0000 0000 0'), false);
    const split = splitMilestoneAmounts(1000.01);
    assert.equal(split.deposit, 300);
    assert.equal(Math.round((split.deposit + split.remainder) * 100) / 100, 1000.01);

    const env = createEnv();
    await seedPartner(env.DB, {
      slug: 'qr-partner',
      company_name: 'QR Partner AG',
      email: 'qr@example.com',
      iban: PARTNER_IBAN,
      street: 'Marktgasse 8',
      postal_code: '3011',
      city: 'Bern'
    });
    const login = await loginPartner(env, 'qr@example.com');
    const cookie = login.cookie.split(';')[0];

    const unauth = await qrPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/invoices/generate-qr', { amount: 100 })
    });
    assert.equal(unauth.status, 401);

    const generated = await qrPost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/invoices/generate-qr',
        {
          format: 'json',
          amount: 1000.01,
          mode: 'milestone_30_70',
          order_tracking_id: '10001',
          message: 'Website Relaunch',
          debtor: { name: 'Kunde Muster', street: 'Hauptstrasse 2', postal_code: '8000', city: 'Zürich', country: 'CH' }
        },
        { Accept: 'application/json', Cookie: cookie }
      )
    });
    const body = await generated.json();
    assert.equal(generated.status, 200);
    assert.equal(generated.headers.get('Cache-Control'), 'no-store');
    assert.equal(generated.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(body.iban, PARTNER_IBAN);
    assert.equal(body.bills.length, 2);
    assert.equal(body.bills[0].title, 'Anzahlung (30%)');
    assert.equal(body.bills[1].title, 'Schlussrechnung nach Abnahme (70%)');
    assert.equal(body.bills[0].amount + body.bills[1].amount, 1000.01);
    for (const bill of body.bills) {
      const lines = bill.payload.split('\n');
      assert.equal(lines[0], 'SPC');
      assert.equal(lines[1], '0200');
      assert.equal(lines[2], '1');
      assert.equal(lines[3], PARTNER_IBAN);
      assert.equal(lines.includes('CH1180808006734009663'), false);
      assert.equal(lines[18], bill.amount.toFixed(2));
      assert.equal(lines[19], 'CHF');
      assert.equal(lines.at(-1), 'EPD');
    }

    const htmlResponse = await qrPost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/invoices/generate-qr',
        {
          amount: 250,
          debtor: { name: 'Kunde Muster', street: 'Hauptstrasse 2', postal_code: '8000', city: 'Zürich' }
        },
        { Cookie: cookie }
      )
    });
    const html = await htmlResponse.text();
    assert.equal(htmlResponse.status, 200);
    assert.match(html, /Swiss QR-bill/);
    assert.match(html, /#D52B1E/);
    assert.match(html, /@media print/);
    const modules = encodeQrModules(body.bills[0].payload);
    assert.equal(qrHasFinderPatterns(modules.modules), true);
  });
});

describe('QR flyer and Leistungsnachweis', () => {
  it('renders a partner flyer and escaped completion certificate', async () => {
    const env = createEnv();
    const partner = await seedPartner(env.DB, {
      slug: 'flyer-it',
      company_name: 'Flyer IT GmbH',
      email: 'flyer@example.com',
      city: 'Utzenstorf',
      sector: 'K'
    });
    await seedRequest(env.DB, {
      tracking_id: '10021',
      customer_name: 'Lara Muster',
      customer_email: 'lara@example.com'
    });
    const login = await loginPartner(env, 'flyer@example.com');
    const cookie = login.cookie.split(';')[0];

    const flyer = await flyerGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/partner/qr-flyer', { headers: { Cookie: cookie } })
    });
    const flyerHtml = await flyer.text();
    assert.equal(flyer.status, 200);
    assert.equal(flyer.headers.get('Cache-Control'), 'no-store');
    assert.match(flyerHtml, /Flyer IT GmbH/);
    assert.match(flyerHtml, /0% Provision im Abo oder 5% pro Auftrag ohne Abo/);
    assert.match(flyerHtml, /https:\/\/rovgo\.ch\/\?partner=flyer-it/);
    assert.match(flyerHtml, /<svg /);

    const created = await certPost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/partner/certificates',
        {
          order_tracking_id: '10021',
          customer_name: '<script>alert(1)</script>Lara',
          service_description: 'Netzwerk <b>Installation</b>',
          completion_date: '2026-12-01',
          warranty_months: 24
        },
        { Cookie: cookie }
      )
    });
    const createdBody = await created.json();
    assert.equal(created.status, 201);
    assert.match(createdBody.certificate.verification_code, /^ROV-LN-/);

    const rendered = await certGet({
      env,
      request: new Request(`https://rovgo.ch/api/v1/certificates?code=${createdBody.certificate.verification_code}`)
    });
    const html = await rendered.text();
    assert.equal(rendered.status, 200);
    assert.equal(rendered.headers.get('Cache-Control'), 'no-store');
    assert.equal(html.includes('<script>alert(1)</script>'), false);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;Lara/);
    assert.match(html, /Leistungsnachweis/);
    assert.equal(partner.slug, 'flyer-it');
  });
});

describe('verified reviews', () => {
  it('accepts only the order customer, rejects duplicates, and returns JSON-LD', async () => {
    const env = createEnv();
    await seedPartner(env.DB, {
      slug: 'review-it',
      company_name: 'Review IT',
      email: 'review@example.com'
    });
    await seedRequest(env.DB, {
      tracking_id: '10031',
      customer_name: 'Nora Beispiel',
      customer_email: 'nora@example.com'
    });

    const missing = await reviewsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/reviews', {
        order_tracking_id: '99999',
        partner_slug: 'review-it',
        rating: 5,
        customer_email: 'nora@example.com'
      })
    });
    assert.equal(missing.status, 404);

    const stranger = await reviewsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/reviews', {
        order_tracking_id: '10031',
        partner_slug: 'review-it',
        rating: 5,
        customer_email: 'stranger@example.com',
        comment: 'Fake'
      })
    });
    assert.equal(stranger.status, 403);

    const created = await reviewsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/reviews', {
        order_tracking_id: '10031',
        partner_slug: 'review-it',
        rating: 5,
        customer_email: 'nora@example.com',
        comment: 'Saubere Arbeit',
        reviewer_display_name: 'Nora B.'
      })
    });
    assert.equal(created.status, 201);

    const duplicate = await reviewsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/reviews', {
        order_tracking_id: '10031',
        partner_slug: 'review-it',
        rating: 4,
        customer_email: 'nora@example.com'
      })
    });
    assert.equal(duplicate.status, 409);

    const listed = await reviewsGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/reviews?partner_slug=review-it')
    });
    const body = await listed.json();
    assert.equal(listed.status, 200);
    assert.equal(body.badge, 'Verifizierter Abschluss');
    assert.equal(body.average_rating, 5);
    assert.equal(body.review_count, 1);
    assert.equal(body.json_ld.aggregateRating['@type'], 'AggregateRating');
    assert.equal(body.json_ld.aggregateRating.reviewCount, 1);
  });

  it('ranks by proximity first and verified rating second, never by paid tier', () => {
    const ranked = rankPartnersByProximity([
      { id: 1, postal_code: '3427', city: 'Utzenstorf', canton: 'BE', country: 'CH', verified_rating: 3, review_count: 2, tier: 'pro', gold_partner: 1 },
      { id: 2, postal_code: '3427', city: 'Utzenstorf', canton: 'BE', country: 'CH', verified_rating: 5, review_count: 4, tier: 'free', gold_partner: 0 },
      { id: 3, postal_code: '8000', city: 'Zürich', canton: 'ZH', country: 'CH', verified_rating: 5, review_count: 20, tier: 'pro', gold_partner: 1 }
    ], { postal_code: '3427', city: 'Utzenstorf', canton: 'BE', country: 'CH' }, 5);
    assert.deepEqual(ranked.map((partner) => partner.id), [2, 1, 3]);
  });
});

describe('partner portal surface', () => {
  it('keeps the portal unescaped-HTML free and links it from partner-werden', async () => {
    const html = await (await portalGet()).text();
    assert.match(html, /ROVGO/);
    assert.match(html, /textContent/);
    assert.equal(html.includes('innerHTML'), false);
    const partnerPage = readFileSync(join(ROOT, 'partner-werden.html'), 'utf8');
    assert.match(partnerPage, /href="\/partner\/portal"/);
    assert.match(partnerPage, /Partner-Login/);
    assert.equal(partnerPage, readFileSync(join(ROOT, 'public/partner-werden.html'), 'utf8'));
    const homepage = readFileSync(join(ROOT, 'rovgo-homepage.js'), 'utf8');
    assert.match(homepage, /partnerRaw/);
    assert.equal(homepage, readFileSync(join(ROOT, 'public/rovgo-homepage.js'), 'utf8'));

    const cachedHome = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/'),
      next: async () => new Response('home', { status: 200 })
    });
    assert.equal(cachedHome.headers.get('Cache-Control'), 'no-cache, no-store, must-revalidate');
    assert.equal(cachedHome.headers.get('CDN-Cache-Control'), 'no-store');
  });
});
