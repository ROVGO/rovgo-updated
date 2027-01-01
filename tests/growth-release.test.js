import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { ensureSchema } from '../functions/_lib/db.js';
import { PROFESSIONS, resolveProfession } from '../functions/_lib/professions.js';
import { onRequestGet as analyticsGet } from '../functions/api/v1/admin/analytics.js';
import { onRequestPost as aiDescribePost } from '../functions/api/v1/ai-describe.js';
import { onRequestPost as aiRequestPost } from '../functions/api/v1/ai-request.js';
import { onRequestGet as catalogGet } from '../functions/api/v1/catalog.js';
import { onRequestPost as trackPost } from '../functions/api/v1/track.js';
import { onRequestPost as cronPost } from '../functions/api/v1/cron/run.js';
import { describeRequest, resetAiDescribeRateLimit } from '../functions/_lib/ai-describe.js';
import { runSlowRequestEscalation } from '../functions/_lib/escalate.js';
import { buildPartnerMatchEmail } from '../functions/_lib/brevo.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const originalFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('api.brevo.com')) {
      return new Response(JSON.stringify({ messageId: 'msg_growth_release' }), { status: 201 });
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

function jsonRequest(url, body, headers = {}) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.44', ...headers },
    body: JSON.stringify(body)
  });
}

describe('batched growth release', () => {
  it('does not disclose customer contact details or raw translations in pre-acceptance partner mail', () => {
    const email = buildPartnerMatchEmail({
      partner: { company_name: 'Service GmbH' },
      request: {
        tracking_id: '10001', sector: 'K', city: 'Bern',
        customer_name: 'Private Customer', customer_email: 'private@example.com',
        customer_phone: '+41 79 123 45 67'
      },
      acceptUrl: 'https://rovgo.ch/accept-token',
      summary: 'Service request [email] [phone]',
      translation: { translated: true, translatedText: 'private@example.com', originalText: 'private@example.com', sourceLang: 'en' }
    });
    for (const body of [email.text, email.html]) {
      assert.doesNotMatch(body, /Private Customer|private@example\.com|\+41 79 123 45 67/);
      assert.match(body, /Service request/);
      assert.match(body, /https:\/\/rovgo\.ch\/accept-token/);
    }
  });
  it('keeps the official profession catalog aligned and rejects invented titles', () => {
    require('../efz-eba-data.js');
    const browser = globalThis.ROVGO_EFZ_EBA.PROFESSIONS.map((job) => job.title);
    assert.deepEqual(PROFESSIONS.map((job) => job.title), browser);
    assert.equal(resolveProfession('Elektroinstallateur/in EFZ').noga, 'F');
    assert.equal(resolveProfession('Chief Happiness Officer'), null);
  });

  it('falls back when Workers AI is missing and never invents a profession', async () => {
    resetAiDescribeRateLimit();
    const result = await describeRequest({}, {
      text: 'Elektroinstallateur für eine Steckdose in Bern 3011',
      lang: 'de',
      country: 'CH',
      plz: '3011'
    });
    assert.equal(result.ok, true);
    assert.equal(result.source, 'fallback');
    assert.equal(result.suggestedSector, 'F');
    assert.equal(result.suggestedProfession, 'Elektroinstallateur/in EFZ');

    const arabic = await describeRequest({}, { text: 'صنبور المطبخ عندي يسرب الماء', lang: 'ar', country: 'CH' });
    assert.equal(arabic.suggestedProfession, 'Sanitärinstallateur/in EFZ');

    const invented = await describeRequest({
      AI: {
        run: async () => ({
          response: 'Chief Happiness Officer|F|-|-'
        })
      }
    }, { text: 'Mein Wasserhahn in der Küche tropft', lang: 'de' });
    assert.equal(invented.source, 'workers-ai');
    assert.equal(invented.suggestedSector, 'F');
    assert.equal(invented.suggestedProfession, 'Sanitärinstallateur/in EFZ');
    assert.equal(invented.text, 'Umfang: Mein Wasserhahn in der Küche tropft');

    const painted = await describeRequest({}, {
      text: 'Ich möchte mein Wohnzimmer in Bern neu streichen lassen',
      lang: 'de',
      country: 'CH',
      plz: '3011'
    });
    assert.equal(painted.suggestedProfession, 'Maler/in EFZ');
    assert.match(painted.text, /Umfang: Ich möchte mein Wohnzimmer in Bern neu streichen lassen/);
    assert.equal(painted.text.includes('streichen lassenUmfang'), false);
    assert.equal((painted.text.match(/streichen lassen/g) || []).length, 1);
  });

  it('keeps the customer words and only stated location and timing', async () => {
    const kept = await describeRequest({
      AI: {
        run: async () => ({
          response: 'maler-efz|C|Flur|next week'
        })
      }
    }, { text: 'Please paint the Flur next week', lang: 'en', country: 'CH', plz: '3011' });
    assert.equal(kept.source, 'workers-ai');
    assert.match(kept.text, /^Scope: Please paint the Flur next week$/m);
    assert.match(kept.text, /Location \/ PLZ: Flur, 3011, CH/);
    assert.match(kept.text, /Timing \/ Requirements: next week/);
    assert.equal(kept.suggestedSector, 'F');

    const dropped = await describeRequest({
      AI: {
        run: async () => ({
          response: 'informatiker-efz|K|الموقع|غدا'
        })
      }
    }, { text: 'محتاج حد يعمل لي موقع لمطعم صغير', lang: 'ar' });
    assert.equal(dropped.text.includes('تصليح موقع'), false);
    assert.match(dropped.text, /محتاج حد يعمل لي موقع لمطعم صغير/);
    assert.equal(dropped.text.includes('الموقع'), false);
    assert.equal(dropped.text.includes('غدا'), false);

    const french = await describeRequest({
      AI: {
        run: async () => ({
          response: 'sanitaerinstallateur-efz|F|Genève|samedi'
        })
      }
    }, { text: 'Le robinet fuit à Genève samedi', lang: 'fr' });
    assert.match(french.text, /samedi/);
    assert.match(french.text, /Genève/);
    assert.equal(french.suggestedProfession, 'Sanitärinstallateur/in EFZ');

    const trusted = await describeRequest({
      AI: {
        run: async () => ({
          response: 'mediamatiker-efz|J|-|I need a new website for my shop'
        })
      }
    }, { text: 'I need a new website for my shop', lang: 'en' });
    assert.equal(trusted.suggestedProfession, 'Mediamatiker/in EFZ');
    assert.equal(trusted.suggestedSector, 'J');
    assert.equal(trusted.text.includes('Timing'), false);
  });

  it('stores a hashed per-IP counter before the global AI counter', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const request = new Request('https://rovgo.ch/api/v1/ai-describe', {
      headers: { 'CF-Connecting-IP': '203.0.113.9' }
    });
    await describeRequest({
      DB: env.DB,
      AI: {
        run: async () => ({
          response: 'maler-efz|F|-|-'
        })
      }
    }, { text: 'Paint the room', lang: 'en' }, request);
    const keys = env.DB.sqlite.prepare(`SELECT key FROM rate_limits WHERE key LIKE 'ai-describe:%'`).all().map((row) => row.key);
    assert.equal(keys.some((key) => key.includes('203.0.113.9')), false);
    assert.equal(keys.some((key) => key.startsWith('ai-describe:ip:')), true);
    assert.equal(keys.some((key) => key.startsWith('ai-describe:day:')), true);
  });

  it('fails closed on the daily AI cap when D1 cannot record usage', async () => {
    const env = createEnv();
    env.DB.prepare = () => { throw new Error('d1 down'); };
    const result = await describeRequest({
      DB: env.DB,
      AI: { run: async () => ({ response: { sector: 'F', profession: '', description: 'Umfang: test request text' } }) }
    }, { text: 'Need an electrician in Bern', lang: 'en' });
    assert.equal(result.source, 'fallback');
  });

  it('requires consent, rejects an invalid profession, and replays an OTP challenge idempotently', async () => {
    const env = createEnv({
      LEAD_ENCRYPTION_KEY: '22'.repeat(32),
      LEAD_OTP_SECRET: 'test-lead-otp-secret'
    });
    await ensureSchema(env.DB);
    const base = {
      sector: 'F',
      city: 'Bern',
      postal_code: '3011',
      customer_name: 'Lara Beispiel',
      customer_email: 'lara-agent@example.com',
      description: 'Steckdose in der Küche ersetzen'
    };

    const noConsent = await aiRequestPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/ai-request', base)
    });
    assert.equal(noConsent.status, 400);

    const badProfession = await aiRequestPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/ai-request', {
        ...base,
        consent: true,
        profession: 'Chief Happiness Officer'
      })
    });
    assert.equal(badProfession.status, 400);

    const created = await aiRequestPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/ai-request', {
        ...base,
        consent: true,
        profession: 'Elektroinstallateur/in EFZ',
        idempotency_key: 'agent-release-1'
      })
    });
    const createdBody = await created.json();
    assert.equal(created.status, 200);
    assert.match(createdBody.challenge_id, /^[a-f0-9]{48}$/);
    assert.equal(createdBody.status, 'OTP_SENT');
    assert.equal(env.DB.sqlite.prepare(`SELECT COUNT(*) AS count FROM paid_leads`).get().count, 0);

    const replay = await aiRequestPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/ai-request', {
        ...base,
        consent: true,
        profession: 'Elektroinstallateur/in EFZ',
        idempotency_key: 'agent-release-1'
      })
    });
    const replayBody = await replay.json();
    assert.equal(replayBody.challenge_id, createdBody.challenge_id);
    assert.equal(replayBody.replayed, true);
  });

  it('does not reveal a request when only the sequential number is guessed', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await env.DB.prepare(
      `INSERT INTO requests (tracking_id, customer_name, customer_email, description, sector, city, status)
       VALUES ('10001', 'Lara Beispiel', 'secret@example.com', 'Geheime Beschreibung', 'K', 'Bern', 'matching')`
    ).run();

    const guessed = await trackPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/track', {
        tracking_number: '10001',
        customer_email: 'other@example.com'
      })
    });
    const guessedBody = await guessed.json();
    assert.equal(guessed.status, 404);
    assert.equal(guessedBody.error, 'Request not found or verification email does not match');
    assert.equal(JSON.stringify(guessedBody).includes('Lara'), false);
    assert.equal(JSON.stringify(guessedBody).includes('secret@example.com'), false);

    const matched = await trackPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/track', {
        tracking_number: '10001',
        customer_email: 'secret@example.com'
      })
    });
    const matchedBody = await matched.json();
    assert.equal(matched.status, 200);
    assert.equal(matchedBody.tracking_number, '10001');
    assert.equal('customer_email' in matchedBody, false);
    assert.equal('description' in matchedBody, false);
  });

  it('searches official professions and keeps admin metrics fail-closed', async () => {
    const catalog = await catalogGet({
      request: new Request('https://rovgo.ch/api/v1/catalog?q=elektroinstallateur&sector=F')
    });
    const catalogBody = await catalog.json();
    assert.equal(catalog.status, 200);
    assert.equal(catalogBody.professions.some((job) => job.title === 'Elektroinstallateur/in EFZ'), true);

    const denied = await analyticsGet({
      env: { OUTREACH_ADMIN_KEY: 'owner-secret' },
      request: new Request('https://rovgo.ch/api/v1/admin/analytics')
    });
    assert.equal(denied.status, 401);

    const queryDenied = await analyticsGet({
      env: { OUTREACH_ADMIN_KEY: 'owner-secret' },
      request: new Request('https://rovgo.ch/api/v1/admin/analytics?key=owner-secret', {
        headers: { Authorization: 'Bearer owner-secret' }
      })
    });
    assert.equal(queryDenied.status, 400);

    const env = createEnv({ OUTREACH_ADMIN_KEY: 'owner-secret' });
    await ensureSchema(env.DB);
    const allowed = await analyticsGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/admin/analytics', {
        headers: { 'X-Admin-Key': 'owner-secret' }
      })
    });
    const metrics = await allowed.json();
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('Cache-Control'), 'no-store');
    assert.equal(typeof metrics.companies.paid, 'number');
    assert.equal(typeof metrics.revenue.mrr_chf, 'number');
    assert.equal(Array.isArray(metrics.series), true);
  });

  it('escalates a slow unmatched request once to a nearby registered partner', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await env.DB.prepare(
      `INSERT INTO requests (tracking_id, customer_name, customer_email, description, sector, city, postal_code, canton, status, created_at)
       VALUES ('10044', 'Lara Beispiel', 'lara@example.com', 'Steckdose ersetzen', 'F', 'Bern', '3011', 'BE', 'matching', datetime('now', '-8 hours'))`
    ).run();
    await env.DB.prepare(
      `INSERT INTO partners (slug, company_name, email, sector, city, postal_code, canton, status)
       VALUES ('bern-elektro', 'Bern Elektro AG', 'elektro@example.com', 'F', 'Bern', '3011', 'BE', 'active')`
    ).run();

    const preview = await runSlowRequestEscalation(env, { dryRun: true, now: Date.now() });
    assert.equal(preview.ok, true);
    assert.equal(preview.processed, 1);
    const matchesAfterDryRun = env.DB.sqlite.prepare(`SELECT COUNT(*) AS total FROM matches`).get();
    assert.equal(Number(matchesAfterDryRun.total), 0);
    const escalated = env.DB.sqlite.prepare(`SELECT escalated_at FROM requests WHERE tracking_id = '10044'`).get();
    assert.equal(escalated.escalated_at, null);

    const first = await runSlowRequestEscalation(env, { dryRun: false, now: Date.now() });
    assert.equal(first.processed, 1);
    const second = await runSlowRequestEscalation(env, { dryRun: false, now: Date.now() });
    assert.equal(second.processed, 0);

    await env.DB.prepare(
      `INSERT INTO partners (slug, company_name, email, sector, city, postal_code, canton, country, status)
       VALUES ('paris-elektro', 'Paris Elektro', 'paris@example.com', 'F', 'Bern', '3011', 'BE', 'FR', 'active')`
    ).run();
    await env.DB.prepare(
      `INSERT INTO requests (tracking_id, customer_name, customer_email, description, sector, city, postal_code, canton, country, status, created_at)
       VALUES ('10045', 'Lara Beispiel', 'lara2@example.com', 'Steckdose ersetzen', 'F', 'Bern', '3011', 'BE', 'CH', 'matching', datetime('now', '-8 hours'))`
    ).run();
    const countryCheck = await runSlowRequestEscalation(env, { dryRun: true, now: Date.now() });
    const foreign = (countryCheck.results || []).flatMap((row) => row.partners || []);
    assert.equal(foreign.some((row) => row.partner_id && String(row.partner_id).includes('paris')), false);
    const paris = env.DB.sqlite.prepare(`SELECT id FROM partners WHERE slug = 'paris-elektro'`).get();
    assert.equal(foreign.some((row) => Number(row.partner_id) === Number(paris.id)), false);

    const denied = await cronPost({
      env: createEnv({ CRON_SECRET: '' }),
      request: jsonRequest('https://rovgo.ch/api/v1/cron/run', { tasks: ['escalate_slow_requests'] })
    });
    assert.equal(denied.status === 401 || denied.status === 503, true);
  });

  it('ships the remote page, baseline brand CSS, and byte-identical public mirrors', () => {
    assert.match(read('rovgo-ds.css'), /\.rovgo-brand-text \.rovgo-square \{[\s\S]*vertical-align: baseline;/);
    assert.equal(read('rovgo-ds.css').includes('align-self: flex-end'), false);
    assert.match(read('remote.html'), /sector=IT/);
    assert.match(read('remote.html'), /\+14/);
    assert.match(read('remote.html'), /WhatsApp \/ SMS: \+41 79 903 14 99/);
    assert.equal(read('remote-page.js').includes('vorausgefülltem'), false);
    assert.match(read('index.html'), /hero-brand rovgo-brand rovgo-brand-text/);
    assert.match(read('rovgo-v7-enterprise.js'), /rovgo-brand rovgo-brand-text/);
    assert.match(read('sitemap-core.xml'), /https:\/\/rovgo\.ch\/remote/);
    assert.equal(read('sitemap-core.xml').includes('/admin'), false);
    for (const file of [
      'remote.html',
      'remote-page.js',
      'rovgo-ds.css',
      'rovgo-homepage.js',
      'rovgo-v4-final.js',
      'rovgo-app-page.js',
      'sw.js',
      'openapi.json',
      'llms.txt',
      'llms-full.txt',
      'sitemap-core.xml',
      '.well-known/mcp.json'
    ]) {
      assert.equal(read(file), read(`public/${file}`), file);
    }
  });
});
