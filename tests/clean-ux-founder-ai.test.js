import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';
import vm from 'node:vm';

import { describeRequest, formatDescribeFallback, resetAiDescribeRateLimit, validateDescribeInput } from '../functions/_lib/ai-describe.js';
import { FOUNDER_SPOTS_CACHE_CONTROL, readFounderSpots } from '../functions/_lib/founder-spots.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestPost as aiDescribePost } from '../functions/api/v1/ai-describe.js';
import { onRequestGet as founderSpotsGet } from '../functions/api/v1/founder-spots.js';
import { onRequestGet as pricingGet } from '../functions/api/v1/pricing.js';
import { ensureSchema, resetSchemaCache } from '../functions/_lib/db.js';
import { createEnv, createMemoryD1 } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['de', 'en', 'fr', 'it', 'es', 'ar', 'pt', 'tr', 'nl', 'pl', 'ru', 'uk', 'zh', 'ja', 'ko', 'hi', 'sv', 'el', 'sq', 'id'];

function read(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

function loadI18n() {
  const sandbox = { window: {} };
  vm.runInNewContext(read('i18n.js'), sandbox);
  return sandbox.window.ROVGO_I18N;
}

function jsonRequest(url, body, headers = {}) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

beforeEach(() => {
  resetAiDescribeRateLimit();
});

afterEach(() => {
  resetAiDescribeRateLimit();
});

describe('clean empty typing fields', () => {
  it('keeps homepage text inputs and textareas empty, labelled, and free of placeholders', () => {
    const index = read('index.html');
    assert.equal(index.includes('data-i18n-placeholder'), false);
    assert.match(index, /id="mainSearch"[^>]*placeholder=/);
    assert.match(index, /<label for="descInput"[^>]*data-i18n="descLabel"/);
    assert.match(index, /<label for="mainSearch"/);
    assert.match(index, /<label for="chatInput"/);
    assert.match(index, /<label for="trackInput"/);
    assert.match(index, /data-i18n="companyName"/);
    assert.match(read('rovgo-ds.css'), /caret-color:\s*#E05A50/);
    assert.match(read('rovgo-ds.css'), /box-shadow:\s*0 0 0 3px rgba\(224, 90, 80, 0\.18\)/);
    assert.equal(index.includes('cantonReady.focus'), false);

    const homepage = read('rovgo-homepage.js');
    assert.equal(homepage.includes('el.placeholder = t[key]'), false);
    assert.match(homepage, /removeAttribute\("placeholder"\)/);
    assert.match(homepage, /startSearchPlaceholderRotation/);
    assert.equal(homepage.includes('cantonReady.focus'), false);
    assert.equal(homepage, read('public/rovgo-homepage.js'));
  });

  it('localizes field labels and assist copy across all 20 languages', () => {
    const pack = loadI18n();
    assert.equal(read('i18n.js'), read('public/i18n.js'));
    for (const lang of LANGS) {
      for (const key of [
        'quickRequestLabel', 'quickContactLabel', 'searchLabel', 'chatLabel', 'trackLabel',
        'sectorSearchLabel', 'aiAssist', 'aiAssistUndo', 'aiAssistApplySector',
        'micDenied', 'trustVerified', 'trustEfzEba', 'trustUid', 'founderSpotsRemaining',
        'heroCountLine', 'searchPh1', 'pricingTitle', 'tabFreeSignup'
      ]) {
        assert.ok(pack[lang][key], `${lang}.${key}`);
      }
    }
    assert.equal(pack.de.aiAssist, 'ROVGO Ai');
    assert.equal(pack.en.aiAssist, 'ROVGO Ai');
    assert.equal(pack.ar.aiAssist, 'ROVGO Ai');
  });
});

describe('AI describe endpoint', () => {
  it('validates input, supports 20 languages, and suggests one of 23 sectors', async () => {
    assert.equal(validateDescribeInput({}).ok, false);
    assert.equal(validateDescribeInput({ text: '' }).ok, false);
    assert.equal(validateDescribeInput({ text: 'x'.repeat(2001) }).ok, false);
    assert.equal(validateDescribeInput({ text: 'Need a plumber', lang: 'zz' }).ok, false);

    for (const lang of LANGS) {
      const formatted = formatDescribeFallback({
        text: 'Klempner tropfender Hahn in Bern 3011 morgen',
        lang,
        country: 'CH',
        plz: '3011'
      });
      assert.equal(formatted.lang, lang);
      assert.match(formatted.text, /Klempner tropfender Hahn in Bern 3011 morgen/);
      assert.equal(formatted.suggestedSector, 'F');
    }

    const cleaning = formatDescribeFallback({ text: 'Wohnungsreinigung in Zürich', lang: 'de' });
    assert.equal(cleaning.suggestedSector, 'O');

    const response = await aiDescribePost({
      env: {},
      request: jsonRequest('https://rovgo.ch/api/v1/ai-describe', {
        text: 'Need an electrician in Bern 3011 tomorrow',
        lang: 'en',
        country: 'CH',
        plz: '3011'
      })
    });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.match(payload.text, /Need an electrician in Bern 3011 tomorrow/);
    assert.equal(payload.suggestedSector, 'F');
    assert.equal(payload.source, 'fallback');
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');

    const invalid = await aiDescribePost({
      env: {},
      request: jsonRequest('https://rovgo.ch/api/v1/ai-describe', { text: '' })
    });
    assert.equal(invalid.status, 400);

    const ai = await describeRequest({
      AI: {
        run: async () => ({ choices: [{ message: { content: JSON.stringify({ sector: 'F', profession: 'elektroinstallateur-efz', scope: 'Replace a socket', location: 'Bern 3011', timing: 'tomorrow' }) } }] })
      }
    }, { text: 'Need an electrician in Bern 3011 tomorrow', lang: 'en', country: 'CH', plz: '3011' });
    assert.equal(ai.ok, true);
    assert.equal(ai.source, 'workers-ai');
    assert.equal(ai.suggestedSector, 'F');
    assert.equal(ai.suggestedProfession, 'Elektroinstallateur/in EFZ');
    assert.equal(ai.text, 'Scope: Need an electrician in Bern 3011 tomorrow\nLocation / PLZ: Bern 3011, CH\nTiming / Requirements: tomorrow');
  });
});

describe('founder spots from D1', () => {
  it('returns live remaining spots and falls back safely when D1 is missing', async () => {
    const empty = await founderSpotsGet({ env: {}, request: new Request('https://rovgo.ch/api/v1/founder-spots') });
    const emptyPayload = await empty.json();
    assert.equal(empty.status, 200);
    assert.equal(emptyPayload.total_limit, 199);
    assert.equal(emptyPayload.business_limit, 100);
    assert.equal(emptyPayload.private_limit, 99);
    assert.equal(emptyPayload.business_claimed, 0);
    assert.equal(emptyPayload.private_claimed, 0);
    assert.equal(emptyPayload.total_remaining, 199);
    assert.equal(emptyPayload.live, true);
    assert.equal(empty.headers.get('Cache-Control'), FOUNDER_SPOTS_CACHE_CONTROL);

    const env = createEnv();
    await ensureSchema(env.DB);
    env.DB.sqlite.prepare(
      `INSERT INTO partners (slug, company_name, contact_name, email, sector, country, status, partner_role)
       VALUES ('acme-bau', 'Acme Bau GmbH', 'Ada Bau', 'biz@example.com', 'F', 'CH', 'pending', 'provider')`
    ).run();
    env.DB.sqlite.prepare(
      `INSERT INTO partners (slug, company_name, contact_name, email, sector, country, status, partner_role)
       VALUES ('max-muster', 'Max Muster', 'Max Muster', 'priv@example.com', 'O', 'CH', 'pending', 'provider')`
    ).run();
    resetSchemaCache(env.DB);

    const live = await founderSpotsGet({ env, request: new Request('https://rovgo.ch/api/v1/founder-spots') });
    const livePayload = await live.json();
    assert.equal(live.status, 200);
    assert.equal(livePayload.business_claimed, 1);
    assert.equal(livePayload.private_claimed, 1);
    assert.equal(livePayload.business_remaining, 99);
    assert.equal(livePayload.private_remaining, 98);
    assert.equal(livePayload.total_remaining, 197);

    const broken = createEnv({ DB: createMemoryD1() });
    const fallback = await readFounderSpots(broken);
    assert.equal(fallback.total_remaining, 199);
    assert.equal(fallback.live, true);

    const pricing = await pricingGet({ env, request: new Request('https://rovgo.ch/api/v1/pricing') });
    const pricingPayload = await pricing.json();
    assert.equal(pricingPayload.founder_spots.total_remaining, 197);
    assert.equal(pricing.headers.get('Cache-Control'), FOUNDER_SPOTS_CACHE_CONTROL);

    const cached = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/api/v1/founder-spots'),
      next: async () => new Response('{"live":true}', {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': FOUNDER_SPOTS_CACHE_CONTROL }
      })
    });
    assert.equal(cached.headers.get('Cache-Control'), FOUNDER_SPOTS_CACHE_CONTROL);
  });
});

describe('Swiss verification badges, cache refresh, and mirrors', () => {
  it('renders localized trust badges and keeps public identity details intact', () => {
    const index = read('index.html');
    assert.match(index, /id="swissTrustStrip"/);
    assert.match(index, /data-i18n="trustVerified">Schweizer Plattform · Utzenstorf BE</);
    assert.match(index, /data-i18n="trustEfzEba">EFZ &amp; EBA Berufe</);
    assert.match(index, /data-i18n="trustUid">nDSG-konform</);
    assert.match(read('rovgo-ds.css'), /#E05A50/);
    assert.match(read('rovgo-ds.css'), /#E60000/);
    assert.match(index, /Koppigenstrasse 13, 3427 Utzenstorf/);
    assert.match(index, /rovgo\.com/);
    assert.match(index, /\+41 79 903 14 99/);
    assert.match(index, /id="founderSpotsLive" data-i18n="launchBadge">Offizieller Start: Januar 2027</);
    assert.match(read('rovgo-homepage.js'), /\/api\/v1\/founder-spots/);
    assert.match(index, /id="descAssistUndo"/);
    assert.match(read('rovgo-v4-final.js'), /rovgo-ai-trigger/);
    assert.match(index, /\?v=20261228g/);

    const pack = loadI18n();
    for (const lang of LANGS) {
      assert.ok(pack[lang].trustVerified);
      assert.ok(pack[lang].trustEfzEba);
      assert.ok(pack[lang].trustUid);
    }
  });

  it('ships rovgo-v27-pwa with network-first HTML/JS and byte-identical public mirrors', () => {
    const sw = read('sw.js');
    assert.equal(sw, read('public/sw.js'));
    assert.match(sw, /rovgo-v27-pwa/);
    assert.match(sw, /self\.skipWaiting\(\)/);
    assert.match(sw, /self\.clients\.claim\(\)/);
    assert.match(sw, /rovgo-v/);
    assert.match(sw, /fetch\(req\)/);
    assert.equal(read('i18n.js'), read('public/i18n.js'));
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    assert.equal(read('pricingConfig.js'), read('public/pricingConfig.js'));
    assert.equal(read('rovgo-engine.js'), read('public/rovgo-engine.js'));
    assert.equal(read('rovgo-v4-final.js'), read('public/rovgo-v4-final.js'));
    assert.equal(existsSync(join(ROOT, 'public/index.html')), false);
    assert.equal(existsSync(join(ROOT, 'ads.txt')), true);
    assert.equal(existsSync(join(ROOT, 'public/ads.txt')), false);
    assert.match(read('rovgo-v4-final.js'), /window\.SpeechRecognition \|\| window\.webkitSpeechRecognition/);
    assert.match(read('rovgo-v4-final.js'), /de-CH/);
    assert.match(read('rovgo-v4-final.js'), /sq-AL/);
    assert.match(read('functions/_middleware.js'), /microphone=\(self\)/);
  });
});
