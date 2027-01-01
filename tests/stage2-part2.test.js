import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { ensureSchema } from '../functions/_lib/db.js';
import { sha256Hex } from '../functions/_lib/crypto.js';
import { readCookie } from '../functions/_lib/private-response.js';
import { validateHttpsWebhookUrl, validateTelegramChatId } from '../functions/_lib/ssrf.js';
import { translateText } from '../functions/_lib/translate.js';
import { dispatchInstantAlerts } from '../functions/_lib/instant-alerts.js';
import { partnerReviewStats } from '../functions/_lib/reviews.js';
import { SCHEMA_VERSION } from '../functions/_lib/schema.js';
import { onRequestGet as bookGet } from '../functions/appointments/book.js';
import { onRequestPost as appointmentPost } from '../functions/api/v1/partner/appointments.js';
import { onRequestGet as confirmGet, onRequestPost as confirmPost } from '../functions/api/v1/appointments/confirm.js';
import { onRequestPatch as profilePatch } from '../functions/api/v1/partner/profile.js';
import { onRequestPost as translatePost } from '../functions/api/v1/partner/translate.js';
import { onRequestOptions as cronOptions, onRequestPost as cronPost } from '../functions/api/v1/cron/run.js';
import { onRequestOptions as nudgeOptions, onRequestPost as nudgePost } from '../functions/api/v1/admin/leads/nudge.js';
import { onRequestPost as strikePost } from '../functions/api/v1/strikes/report.js';
import { onRequestGet as strikesGet, onRequestOptions as strikesOptions } from '../functions/api/v1/admin/strikes.js';
import { onRequestOptions as strikeReviewOptions, onRequestPost as strikeReview } from '../functions/api/v1/admin/strikes/review.js';
import { sendWhatsAppWebhook } from '../functions/_lib/instant-alerts.js';
import { confirmAppointment } from '../functions/_lib/appointments.js';
import { isIdentityBanned } from '../functions/_lib/bans.js';
import { onRequestPost as requestLinkPost } from '../functions/api/v1/partner/auth/request-link.js';
import { onRequestPost as verifyPost } from '../functions/api/v1/partner/auth/verify.js';
import { onRequestGet as partnerCertGet } from '../functions/api/v1/partner/certificates.js';
import { onRequestPost as registerPost } from '../functions/api/v1/providers/register.js';
import { onRequestPost as aiPost } from '../functions/api/v1/ai-request.js';
import { runGeoMatch } from '../functions/_lib/matching.js';
import { hashIdentity } from '../functions/_lib/bans.js';
import { createEnv } from './d1-mock.js';

const PARTNER_IBAN = 'CH9300762011623852957';
const ADMIN_KEY = 'stage2-part2-admin';
const originalFetch = globalThis.fetch;
const sentMail = [];
const outbound = [];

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
    partner.phone || '0790000000',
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
      tracking_id, form_type, sector, postal_code, city, country, customer_name, customer_email, customer_phone, description, language, lang, status
    ) VALUES (?, 'anfrage', 'K', '3427', 'Utzenstorf', 'CH', ?, ?, ?, ?, ?, ?, 'received')`
  ).bind(
    request.tracking_id,
    request.customer_name,
    request.customer_email,
    request.customer_phone || '0791112233',
    request.description || 'Need IT support',
    request.language || 'de',
    request.language || 'de'
  ).run();
}

function cookieFrom(response) {
  return response.headers.get('Set-Cookie') || '';
}

async function loginPartner(env, email) {
  await requestLinkPost({
    env,
    request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/request-link', { email })
  });
  const mail = sentMail.find((item) => (item.to || []).some((entry) => String(entry.email).toLowerCase() === String(email).toLowerCase()));
  const token = decodeURIComponent(String(mail.textContent).match(/token=([^\s]+)/)[1]);
  const verified = await verifyPost({
    env,
    request: jsonRequest('https://rovgo.ch/api/v1/partner/auth/verify', { token })
  });
  return cookieFrom(verified);
}

beforeEach(() => {
  sentMail.length = 0;
  outbound.length = 0;
  globalThis.__rovgoRateLimitStore = new Map();
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    outbound.push({ url: href, options });
    if (href.includes('api.brevo.com')) {
      sentMail.push(JSON.parse(options.body || '{}'));
      return new Response(JSON.stringify({ messageId: `msg_${sentMail.length}` }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (href.includes('api.deepl.com') || href.includes('api-free.deepl.com')) {
      return new Response(JSON.stringify({ translations: [{ text: 'Hallo Welt' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (href.includes('api.telegram.org')) {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (href.includes('hooks.example.com')) {
      return new Response('ok', { status: 200 });
    }
    return originalFetch(url, options);
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('schema version 17', () => {
  it('creates appointment, strike, and ban tables', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    assert.equal(SCHEMA_VERSION, '17');
    const tables = env.DB.sqlite.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all().map((row) => row.name);
    for (const name of ['appointments', 'strike_reports', 'banned_identities', 'retention_notices', 'partner_weekly_digests']) {
      assert.equal(tables.includes(name), true, name);
    }
  });
});

describe('appointments', () => {
  it('proposes 3 slots, books only via POST, and rejects replay or invalid slots', async () => {
    const env = createEnv();
    const partner = await seedPartner(env.DB, {
      slug: 'slot-it',
      company_name: 'Slot IT',
      email: 'slot@example.com'
    });
    await seedRequest(env.DB, {
      tracking_id: '10041',
      customer_name: 'Lara Beispiel',
      customer_email: 'lara@example.com'
    });
    const cookie = await loginPartner(env, partner.email);
    const slots = [
      '2026-12-24T09:00:00.000Z',
      '2026-12-24T11:00:00.000Z',
      '2026-12-24T14:00:00.000Z'
    ];
    const proposed = await appointmentPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/partner/appointments', {
        order_tracking_id: '10041',
        customer_address: 'Bahnhofstrasse 2',
        slots
      }, { Cookie: cookie })
    });
    const proposedBody = await proposed.json();
    assert.equal(proposed.status, 201);
    assert.equal(proposedBody.appointment.proposed_slots.length, 3);
    const mail = sentMail.find((item) => String(item.subject || '').includes('Terminvorschläge'));
    assert.ok(mail);
    const token = decodeURIComponent(String(mail.textContent).match(/token=([^\s&]+)/)[1]);
    const stored = await env.DB.prepare(`SELECT booking_token_hash, status FROM appointments`).first();
    assert.equal(stored.booking_token_hash, await sha256Hex(token));
    assert.equal(stored.status, 'proposed');

    const page = await bookGet({
      env,
      request: new Request(`https://rovgo.ch/appointments/book?token=${encodeURIComponent(token)}&slot=1`)
    });
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('Cache-Control'), 'no-store');
    const stillProposed = await env.DB.prepare(`SELECT status FROM appointments`).first();
    assert.equal(stillProposed.status, 'proposed');

    const getConfirm = await confirmGet();
    assert.equal(getConfirm.status, 405);

    const invalid = await confirmPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/appointments/confirm', { token, slot: 9 })
    });
    assert.equal(invalid.status, 400);

    const confirmed = await confirmPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/appointments/confirm', { token, slot: 1 })
    });
    assert.equal(confirmed.status, 200);
    const booked = await env.DB.prepare(`SELECT status, confirmed_slot FROM appointments`).first();
    assert.equal(booked.status, 'confirmed');
    assert.equal(booked.confirmed_slot, slots[1]);

    const replay = await confirmPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/appointments/confirm', { token, slot: 0 })
    });
    assert.equal(replay.status, 409);
  });
});

describe('instant alerts and SSRF', () => {
  it('accepts numeric telegram ids and rejects private webhook targets', () => {
    assert.equal(validateTelegramChatId('-100123').ok, true);
    assert.equal(validateTelegramChatId('abc').ok, false);
    assert.equal(validateHttpsWebhookUrl('https://hooks.example.com/rovgo').ok, true);
    for (const url of [
      'http://hooks.example.com/rovgo',
      'https://127.0.0.1/hook',
      'https://169.254.169.254/latest',
      'https://10.0.0.1/hook',
      'https://localhost/hook',
      'https://[::ffff:127.0.0.1]/webhook',
      'https://[::ffff:169.254.169.254]/latest',
      'https://[fe80::1]/hook',
      'https://[febf::1]/hook'
    ]) {
      assert.equal(validateHttpsWebhookUrl(url).ok, false, url);
    }
    assert.equal(validateHttpsWebhookUrl('https://fcm.googleapis.com/hook').ok, true);
  });

  it('stores alert settings and dispatches telegram/whatsapp without throwing', async () => {
    const env = createEnv({ TELEGRAM_BOT_TOKEN: 'telegram-test-token' });
    const partner = await seedPartner(env.DB, {
      slug: 'alert-it',
      company_name: 'Alert IT',
      email: 'alert@example.com'
    });
    const cookie = await loginPartner(env, partner.email);
    const rejected = await profilePatch({
      env,
      request: new Request('https://rovgo.ch/api/v1/partner/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ whatsapp_webhook_url: 'https://127.0.0.1/hook' })
      })
    });
    assert.equal(rejected.status, 400);

    const saved = await profilePatch({
      env,
      request: new Request('https://rovgo.ch/api/v1/partner/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          telegram_chat_id: '123456',
          whatsapp_webhook_url: 'https://hooks.example.com/rovgo',
          instant_alerts_enabled: true
        })
      })
    });
    assert.equal(saved.status, 200);
    const fresh = await env.DB.prepare(`SELECT * FROM partners WHERE id = ?`).bind(partner.id).first();
    const dispatched = await dispatchInstantAlerts(env, {
      partner: fresh,
      request: { sector: 'K', city: 'Utzenstorf', tracking_id: '10041' },
      acceptUrl: 'https://rovgo.ch/api/v1/match?action=accept&token=abc'
    });
    assert.equal(dispatched.telegram.ok, true);
    assert.equal(dispatched.whatsapp.ok, true);
    assert.equal(outbound.some((item) => item.url.includes('api.telegram.org')), true);
    assert.equal(outbound.some((item) => item.url.includes('hooks.example.com')), true);
  });
});

describe('cron automation', () => {
  it('fails closed, rejects query secrets, and supports dry_run', async () => {
    const unset = createEnv({ OUTREACH_ADMIN_KEY: '', CRON_SECRET: '' });
    const closed = await cronPost({
      env: unset,
      request: jsonRequest('https://rovgo.ch/api/v1/cron/run', { dry_run: true })
    });
    assert.equal(closed.status, 503);

    const env = createEnv({ CRON_SECRET: 'cron-secret', OUTREACH_ADMIN_KEY: ADMIN_KEY });
    const query = await cronPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/cron/run?cron_secret=cron-secret', { dry_run: true })
    });
    assert.equal(query.status, 400);

    const wrong = await cronPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/cron/run', { dry_run: true }, { Authorization: 'Bearer nope' })
    });
    assert.equal(wrong.status, 401);

    const dry = await cronPost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/cron/run',
        { dry_run: true, tasks: ['appointment_reminders', 'renewal_hook', 'weekly_digest', 'leads_nudge'] },
        { Authorization: 'Bearer cron-secret' }
      )
    });
    assert.equal(dry.status, 200);
    assert.equal(dry.headers.get('Cache-Control'), 'no-store');
    assert.equal(dry.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    const body = await dry.json();
    assert.equal(body.dry_run, true);
    assert.equal(sentMail.length, 0);
  });

  it('sends 24h/12h reminders, renewal, digest, and lawful nudge only once', async () => {
    const env = createEnv({ CRON_SECRET: 'cron-secret', OUTREACH_ADMIN_KEY: ADMIN_KEY });
    const partner = await seedPartner(env.DB, {
      slug: 'cron-it',
      company_name: 'Cron IT',
      email: 'cron@example.com'
    });
    await env.DB.prepare(`UPDATE partners SET subscription_free_until = ? WHERE id = ?`)
      .bind(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(), partner.id)
      .run();
    await seedRequest(env.DB, {
      tracking_id: '10051',
      customer_name: 'Cron Kunde',
      customer_email: 'cron-kunde@example.com'
    });
    const soon = new Date(Date.now() + 10 * 60 * 60 * 1000).toISOString();
    await env.DB.prepare(
      `INSERT INTO appointments (
        order_tracking_id, partner_id, partner_email, customer_name, customer_email, customer_phone,
        customer_address, proposed_slots_json, confirmed_slot, status, booking_token_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)`
    ).bind(
      '10051',
      partner.id,
      partner.email,
      'Cron Kunde',
      'cron-kunde@example.com',
      '0791112233',
      'Bahnhofstrasse 2',
      JSON.stringify([soon, soon, soon]),
      soon,
      'hash-appt-1'
    ).run();

    await env.DB.prepare(
      `INSERT INTO outreach_leads (company_name, email, city, lawful_basis, unsubscribed, created_at)
       VALUES ('Lead GmbH', 'lead@example.com', 'Utzenstorf', 'opt_in', 0, datetime('now', '-2 days'))`
    ).run();
    const lead = await env.DB.prepare(`SELECT id FROM outreach_leads WHERE email = 'lead@example.com'`).first();
    await env.DB.prepare(
      `INSERT INTO outreach_deliveries (request_id, outreach_lead_id, token_hash, status, created_at)
       VALUES (1, ?, 'lead-hash', 'sent', datetime('now', '-2 days'))`
    ).bind(lead.id).run();
    await env.DB.prepare(
      `INSERT INTO outreach_leads (company_name, email, city, lawful_basis, unsubscribed)
       VALUES ('No Basis', 'nobasis@example.com', 'Utzenstorf', 'none', 0)`
    ).run();
    await env.DB.prepare(
      `INSERT INTO outreach_leads (company_name, email, city, lawful_basis, unsubscribed)
       VALUES ('Unsub', 'unsub@example.com', 'Utzenstorf', 'opt_in', 1)`
    ).run();
    await env.DB.prepare(
      `INSERT INTO outreach_suppressions (email, reason) VALUES ('suppressed@example.com', 'unsubscribe')`
    ).run();
    await env.DB.prepare(
      `INSERT INTO outreach_leads (company_name, email, city, lawful_basis, unsubscribed)
       VALUES ('Suppressed', 'suppressed@example.com', 'Utzenstorf', 'existing_relationship', 0)`
    ).run();

    const first = await cronPost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/cron/run',
        { tasks: ['appointment_reminders', 'renewal_hook', 'weekly_digest', 'leads_nudge'] },
        { Authorization: 'Bearer cron-secret' }
      )
    });
    assert.equal(first.status, 200);
    const firstBody = await first.json();
    assert.equal(firstBody.tasks.appointment_reminders.processed >= 1, true);
    assert.equal(firstBody.tasks.renewal_hook.processed, 1);
    assert.equal(firstBody.tasks.leads_nudge.processed, 1);
    const mailed = sentMail.length;
    assert.equal(mailed > 0, true);

    const second = await cronPost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/cron/run',
        { tasks: ['appointment_reminders', 'renewal_hook', 'weekly_digest', 'leads_nudge'] },
        { Authorization: 'Bearer cron-secret' }
      )
    });
    const secondBody = await second.json();
    assert.equal(secondBody.tasks.appointment_reminders.processed, 0);
    assert.equal(secondBody.tasks.renewal_hook.processed, 0);
    assert.equal(secondBody.tasks.leads_nudge.processed, 0);
    assert.equal(sentMail.length, mailed);

    const nudge = await nudgePost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/admin/leads/nudge', {}, { Authorization: 'Bearer cron-secret' })
    });
    assert.equal(nudge.status, 200);
    const leadRow = await env.DB.prepare(`SELECT nudge_sent_at FROM outreach_leads WHERE email = 'lead@example.com'`).first();
    assert.ok(leadRow.nudge_sent_at);
    const skipped = await env.DB.prepare(`SELECT nudge_sent_at FROM outreach_leads WHERE email = 'nobasis@example.com'`).first();
    assert.equal(skipped.nudge_sent_at, null);
  });
});

describe('auto translator', () => {
  it('uses DeepL when configured and falls back when unconfigured', async () => {
    const deepl = await translateText(
      { DEEPL_API_KEY: 'abc:fx' },
      'Hello world',
      { sourceLang: 'en', targetLang: 'de' }
    );
    assert.equal(deepl.translated, true);
    assert.equal(deepl.translatedText, 'Hallo Welt');
    assert.equal(outbound.some((item) => item.url.includes('api-free.deepl.com')), true);

    const fallback = await translateText({}, 'Hello world', { sourceLang: 'en', targetLang: 'de' });
    assert.equal(fallback.translated, false);
    assert.equal(fallback.originalText, 'Hello world');
    assert.equal(fallback.translatedText, null);

    const ai = await translateText(
      { AI: { run: async () => ({ translated_text: 'Bonjour' }) } },
      'Hello',
      { sourceLang: 'en', targetLang: 'fr' }
    );
    assert.equal(ai.translated, true);
    assert.equal(ai.translatedText, 'Bonjour');
  });

  it('exposes an authenticated partner translate endpoint', async () => {
    const env = createEnv({ DEEPL_API_KEY: 'live-key' });
    await seedPartner(env.DB, { slug: 'tr-it', company_name: 'TR IT', email: 'tr@example.com' });
    const cookie = await loginPartner(env, 'tr@example.com');
    const response = await translatePost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/partner/translate',
        { text: 'Hello', source_lang: 'en', target_lang: 'de' },
        { Cookie: cookie }
      )
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.translatedText, 'Hallo Welt');
  });
});

describe('strikes and bans', () => {
  it('keeps reports pending and escalates only after owner approval', async () => {
    const env = createEnv({ OUTREACH_ADMIN_KEY: ADMIN_KEY });
    const partner = await seedPartner(env.DB, {
      slug: 'strike-it',
      company_name: 'Strike IT',
      email: 'strike@example.com',
      phone: '0795554433'
    });
    await seedRequest(env.DB, {
      tracking_id: '10061',
      customer_name: 'Strike Kunde',
      customer_email: 'strike-kunde@example.com'
    });
    const requestRow = await env.DB.prepare(`SELECT id FROM requests WHERE tracking_id = '10061'`).first();
    await env.DB.prepare(
      `INSERT INTO matches (request_id, partner_id, token_hash, status) VALUES (?, ?, 'strike-match', 'accepted')`
    ).bind(requestRow.id, partner.id).run();
    const cookie = await loginPartner(env, partner.email);
    const reported = await strikePost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/strikes/report',
        { order_tracking_id: '10061', customer_email: 'strike-kunde@example.com', reason: 'No-Show' }
      )
    });
    const reportedBody = await reported.json();
    assert.equal(reported.status, 201);
    assert.equal(reportedBody.report.status, 'pending');
    const before = await env.DB.prepare(`SELECT strikes_count, banned FROM partners WHERE id = ?`).bind(partner.id).first();
    assert.equal(Number(before.strikes_count || 0), 0);
    assert.equal(Number(before.banned || 0), 0);

    const listed = await strikesGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/admin/strikes?status=pending', {
        headers: { Authorization: `Bearer ${ADMIN_KEY}` }
      })
    });
    assert.equal(listed.status, 200);

    async function approve(id) {
      return strikeReview({
        env,
        request: jsonRequest(
          'https://rovgo.ch/api/v1/admin/strikes/review',
          { id, decision: 'approved' },
          { Authorization: `Bearer ${ADMIN_KEY}` }
        )
      });
    }

    const first = await approve(reportedBody.report.id);
    assert.equal((await first.json()).resulting_strike_level, 1);
    const afterFirst = await env.DB.prepare(`SELECT strikes_count, banned, suspended_until FROM partners WHERE id = ?`).bind(partner.id).first();
    assert.equal(Number(afterFirst.strikes_count), 1);
    assert.equal(afterFirst.suspended_until, null);

    const secondReport = await strikePost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/strikes/report',
        { order_tracking_id: '10061', customer_email: 'strike-kunde@example.com', reason: 'No-Show 2' }
      )
    });
    const secondId = (await secondReport.json()).report.id;
    const second = await approve(secondId);
    assert.equal((await second.json()).resulting_strike_level, 2);
    const afterSecond = await env.DB.prepare(`SELECT * FROM partners WHERE id = ?`).bind(partner.id).first();
    assert.equal(Number(afterSecond.strikes_count), 2);
    assert.ok(afterSecond.suspended_until);

    await seedRequest(env.DB, {
      tracking_id: '10062',
      customer_name: 'Match Kunde',
      customer_email: 'match-kunde@example.com'
    });
    const request = await env.DB.prepare(`SELECT * FROM requests WHERE tracking_id = '10062'`).first();
    const matched = await runGeoMatch(env, request, { notify: false });
    assert.equal(matched.matched, 0);

    const thirdReport = await strikePost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/strikes/report',
        { order_tracking_id: '10061', customer_email: 'strike-kunde@example.com', reason: 'No-Show 3' }
      )
    });
    assert.ok(cookie);
    const thirdId = (await thirdReport.json()).report.id;
    const third = await approve(thirdId);
    assert.equal((await third.json()).resulting_strike_level, 3);
    const banned = await env.DB.prepare(`SELECT banned, email FROM partners WHERE id = ?`).bind(partner.id).first();
    assert.equal(Number(banned.banned), 1);
    const emailHash = await hashIdentity('strike@example.com', 'email');
    const storedHash = await env.DB.prepare(`SELECT identity_hash FROM banned_identities WHERE identity_hash = ?`).bind(emailHash).first();
    assert.equal(storedHash.identity_hash, emailHash);

    const register = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', {
        company_name: 'Strike IT Again',
        email: 'strike@example.com',
        phone: '0795554433',
        sector: 'IT',
        city: 'Utzenstorf',
        postal_code: '3427',
        consent: true
      })
    });
    const registerBody = await register.json();
    assert.equal(register.status, 200);
    assert.equal(registerBody.created, false);
  });
});

describe('PR 28 polish', () => {
  it('returns null for malformed cookies and rejects the ROVGO subscription IBAN on profile update', async () => {
    const request = new Request('https://rovgo.ch/partner/portal', {
      headers: { Cookie: 'rovgo_partner_session=%ZZ' }
    });
    assert.equal(readCookie(request, 'rovgo_partner_session'), null);

    const env = createEnv();
    await seedPartner(env.DB, { slug: 'iban-it', company_name: 'IBAN IT', email: 'iban@example.com' });
    const cookie = await loginPartner(env, 'iban@example.com');
    const rejected = await profilePatch({
      env,
      request: new Request('https://rovgo.ch/api/v1/partner/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ iban: 'CH11 8080 8006 7340 0966 3' })
      })
    });
    assert.equal(rejected.status, 400);
  });

  it('ensures schema on partner certificate GET and counts reviews beyond 50 rows', async () => {
    const env = createEnv();
    const missing = await partnerCertGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/partner/certificates?code=ROV-LN-ABCDEF')
    });
    assert.equal(missing.status, 404);

    await seedPartner(env.DB, { slug: 'many-it', company_name: 'Many IT', email: 'many@example.com' });
    for (let i = 0; i < 51; i += 1) {
      await env.DB.prepare(
        `INSERT INTO verified_reviews (order_tracking_id, partner_slug, rating, comment, verified)
         VALUES (?, 'many-it', 5, 'ok', 1)`
      ).bind(`rev-${i}`).run();
    }
    const stats = await partnerReviewStats(env, 'many-it');
    assert.equal(stats.review_count, 51);
    assert.equal(stats.average_rating, 5);
    assert.equal(stats.reviews.length, 50);
  });
});

describe('banned customer intake', () => {
  it('blocks request submission for hashed banned identities', async () => {
    const env = createEnv({
      LEAD_ENCRYPTION_KEY: '22'.repeat(32),
      LEAD_OTP_SECRET: 'test-lead-otp-secret'
    });
    await ensureSchema(env.DB);
    const hash = await hashIdentity('blocked@example.com', 'email');
    await env.DB.prepare(
      `INSERT INTO banned_identities (identity_hash, identity_type, reason) VALUES (?, 'email', 'test')`
    ).bind(hash).run();
    const response = await aiPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/ai-request', {
        sector: 'IT',
        city: 'Utzenstorf',
        customer_name: 'Blocked',
        customer_email: 'blocked@example.com',
        description: 'Need a technician today',
        consent: true
      })
    });
    assert.equal(response.status, 403);
  });
});

describe('PR 29 review blockers and cleanups', () => {
  it('rejects IPv6-mapped loopback and metadata webhook URLs', () => {
    assert.equal(validateHttpsWebhookUrl('https://[::ffff:127.0.0.1]/webhook').ok, false);
    assert.equal(validateHttpsWebhookUrl('https://[::ffff:169.254.169.254]/latest').ok, false);
    assert.equal(validateHttpsWebhookUrl('https://fcm.googleapis.com/hook').ok, true);
  });

  it('does not follow WhatsApp webhook redirects', async () => {
    await sendWhatsAppWebhook(
      { whatsapp_webhook_url: 'https://hooks.example.com/rovgo' },
      { service: 'K', city: 'Utzenstorf', tracking_id: '10041', accept_url: 'https://rovgo.ch/' }
    );
    const call = outbound.find((item) => item.url.includes('hooks.example.com'));
    assert.ok(call);
    assert.notEqual(call.options.redirect, 'follow');
    assert.equal(call.options.redirect, 'error');
  });

  it('returns empty 204 responses for CORS preflight on cron and strike admin endpoints', async () => {
    for (const handler of [cronOptions, nudgeOptions, strikesOptions, strikeReviewOptions]) {
      const response = await handler();
      assert.equal(response.status, 204);
      assert.equal(await response.text(), '');
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
    }
  });

  it('rejects empty, null, undefined, and false appointment slots', async () => {
    const env = createEnv();
    const partner = await seedPartner(env.DB, {
      slug: 'slot-guard',
      company_name: 'Slot Guard',
      email: 'slot-guard@example.com'
    });
    await seedRequest(env.DB, {
      tracking_id: '10071',
      customer_name: 'Slot Kunde',
      customer_email: 'slot-kunde@example.com'
    });
    const cookie = await loginPartner(env, partner.email);
    const proposed = await appointmentPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/partner/appointments', {
        order_tracking_id: '10071',
        slots: ['2026-12-24T09:00:00.000Z', '2026-12-24T11:00:00.000Z', '2026-12-24T14:00:00.000Z']
      }, { Cookie: cookie })
    });
    assert.equal(proposed.status, 201);
    const mail = sentMail.find((item) => String(item.subject || '').includes('Terminvorschläge'));
    const token = decodeURIComponent(String(mail.textContent).match(/token=([^\s&]+)/)[1]);
    for (const slot of ['', null, undefined, false]) {
      const result = await confirmAppointment(env, { token, slot });
      assert.equal(result.status, 400, String(slot));
    }
    const stillProposed = await env.DB.prepare(`SELECT status FROM appointments WHERE order_tracking_id = '10071'`).first();
    assert.equal(stillProposed.status, 'proposed');
  });

  it('returns the inserted strike report by last_row_id', async () => {
    const env = createEnv({ OUTREACH_ADMIN_KEY: ADMIN_KEY });
    const partner = await seedPartner(env.DB, {
      slug: 'strike-id',
      company_name: 'Strike ID',
      email: 'strike-id@example.com'
    });
    await seedRequest(env.DB, {
      tracking_id: '10081',
      customer_name: 'Erste',
      customer_email: 'erste@example.com'
    });
    await seedRequest(env.DB, {
      tracking_id: '10082',
      customer_name: 'Zweite',
      customer_email: 'zweite@example.com'
    });
    const cookie = await loginPartner(env, partner.email);
    const first = await strikePost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/strikes/report',
        { order_tracking_id: '10081', reason: 'first' },
        { Cookie: cookie }
      )
    });
    const second = await strikePost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/strikes/report',
        { order_tracking_id: '10082', reason: 'second' },
        { Cookie: cookie }
      )
    });
    const firstBody = await first.json();
    const secondBody = await second.json();
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(firstBody.report.order_tracking_id, '10081');
    assert.equal(secondBody.report.order_tracking_id, '10082');
    assert.notEqual(firstBody.report.id, secondBody.report.id);
  });

  it('skips zero-request nudges and keeps earlier invitation token hashes', async () => {
    const env = createEnv({ CRON_SECRET: 'cron-secret' });
    await ensureSchema(env.DB);
    await env.DB.prepare(
      `INSERT INTO outreach_leads (company_name, email, city, lawful_basis, unsubscribed, created_at)
       VALUES ('Quiet Lead', 'quiet@example.com', 'Nowhereville', 'opt_in', 0, datetime('now', '-2 days'))`
    ).run();
    const quiet = await env.DB.prepare(`SELECT id FROM outreach_leads WHERE email = 'quiet@example.com'`).first();
    await env.DB.prepare(
      `INSERT INTO outreach_deliveries (request_id, outreach_lead_id, token_hash, status, created_at)
       VALUES (1, ?, 'quiet-hash', 'sent', datetime('now', '-2 days'))`
    ).bind(quiet.id).run();

    await seedRequest(env.DB, {
      tracking_id: '10091',
      customer_name: 'Nudge Kunde',
      customer_email: 'nudge-kunde@example.com'
    });
    await env.DB.prepare(
      `INSERT INTO outreach_leads (company_name, email, city, lawful_basis, unsubscribed, created_at)
       VALUES ('Busy Lead', 'busy@example.com', 'Utzenstorf', 'opt_in', 0, datetime('now', '-2 days'))`
    ).run();
    const busy = await env.DB.prepare(`SELECT id FROM outreach_leads WHERE email = 'busy@example.com'`).first();
    await env.DB.prepare(
      `INSERT INTO outreach_deliveries (request_id, outreach_lead_id, token_hash, status, created_at)
       VALUES (2, ?, 'busy-original-hash', 'sent', datetime('now', '-2 days'))`
    ).bind(busy.id).run();

    const quietRun = await nudgePost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/admin/leads/nudge', {}, { Authorization: 'Bearer cron-secret' })
    });
    const quietBody = await quietRun.json();
    assert.equal(quietBody.results.some((row) => row.lead_id === quiet.id), false);
    const quietLead = await env.DB.prepare(`SELECT nudge_sent_at FROM outreach_leads WHERE id = ?`).bind(quiet.id).first();
    assert.equal(quietLead.nudge_sent_at, null);

    const busyDelivery = await env.DB.prepare(`SELECT token_hash FROM outreach_deliveries WHERE outreach_lead_id = ?`).bind(busy.id).first();
    assert.equal(busyDelivery.token_hash, 'busy-original-hash');
    const busyLead = await env.DB.prepare(`SELECT nudge_sent_at, nudge_token_hash FROM outreach_leads WHERE id = ?`).bind(busy.id).first();
    assert.ok(busyLead.nudge_sent_at);
    assert.ok(busyLead.nudge_token_hash);
  });

  it('blocks intake when a level-2 suspension matches the phone hash', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const phoneHash = await hashIdentity('0795550000', 'phone');
    await env.DB.prepare(
      `INSERT INTO strike_reports (
        order_tracking_id, target_type, target_email_hash, target_phone_hash, target_label,
        reporter_type, reason, status, resulting_strike_level, reviewed_at
      ) VALUES ('10099', 'customer', 'email-hash-other', ?, 'Kunde', 'partner', 'No-Show', 'approved', 2, datetime('now'))`
    ).bind(phoneHash).run();
    assert.equal(await isIdentityBanned(env, { email: 'other@example.com', phone: '0795550000' }), true);
  });
});
