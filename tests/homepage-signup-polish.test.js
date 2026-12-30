import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import vm from 'node:vm';

import { ensureSchema } from '../functions/_lib/db.js';
import { registerProvider } from '../functions/_lib/providers.js';
import { createEnv } from './d1-mock.js';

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

describe('homepage partner CTA, signup model, and payment modal', () => {
  it('restores Partner werden, opens the pricing modal, and leads that modal to homepage signup', () => {
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    assert.match(index, /id="headerSignupCta"[^>]*data-i18n="partner">Partner werden</);
    assert.match(index, /class="btn-partner js-partner-cta" id="headerSignupCta"/);
    assert.match(homepage, /document\.querySelectorAll\("\.js-partner-cta"\)/);
    assert.match(homepage, /openOverlay\("paymentModal"\)/);
    assert.match(index, /id="paymentModalLink"[^>]*href="#partner"/);
    assert.match(homepage, /setTriTab\("anmeldung", false\)/);
    assert.match(homepage, /jumpToRequestForm\(\)/);
    assert.equal(homepage.includes('headerSignupCta.addEventListener'), false);
  });

  it('shows the earning model only on homepage signup and posts it to registerProvider', async () => {
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    assert.match(index, /id="earningModelBlock" hidden/);
    assert.match(index, /name="earning_model" value="subscription"/);
    assert.match(index, /name="earning_model" value="commission"/);
    assert.match(homepage, /earningModelBlock\.hidden = tab !== "anmeldung"/);
    assert.match(homepage, /fetch\("\/api\/v1\/providers\/register"/);
    assert.match(homepage, /earning_model: \(\(form\.querySelector\('input\[name="earning_model"\]:checked'\)/);

    const env = createEnv();
    await ensureSchema(env.DB);
    const homepagePayload = {
      company_name: 'Homepage Partner',
      contact_name: 'Homepage Partner',
      email: 'homepage-signup@example.com',
      phone: '+41791234567',
      sector: 'F',
      professions: 'Maler',
      city: 'Utzenstorf',
      postal_code: '3427',
      country: 'CH',
      language: 'de',
      earning_model: 'commission',
      receive_requests: true,
      consent: true
    };
    const created = await registerProvider(env, homepagePayload);
    assert.equal(created.status, 201);
    const stored = await env.DB.prepare(`SELECT earning_model FROM partners WHERE email = ?`).bind('homepage-signup@example.com').first();
    assert.equal(stored.earning_model, 'commission');
    const provider = await env.DB.prepare(`SELECT earning_model FROM providers WHERE email = ?`).bind('homepage-signup@example.com').first();
    assert.equal(provider.earning_model, 'commission');
  });

  it('localizes the payment country picker, price line, and signup CTA in all 20 languages', () => {
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    const v7 = read('rovgo-v7-enterprise.js');
    const pack = loadI18n();
    assert.match(index, /id="paymentCountrySelect"/);
    assert.match(index, /id="paymentTierSelect"/);
    assert.match(index, /value="TIER_1_CH"/);
    assert.match(index, /value="TIER_4_DEVELOPING_DEFAULT"/);
    assert.equal(index.includes('>Emerging'), false);
    assert.equal(index.includes('>Developing'), false);
    assert.equal(index.includes('Preisstufe wählen'), false);
    assert.match(homepage, /getCountryPricing\(country\.iso\)/);
    assert.match(homepage, /data-legacy-price/);
    assert.match(v7, /data-legacy-price/);
    assert.match(index, /Ihr Tarif: 14\.90 CHF \/ Monat \(monatlich kündbar\) oder 99.– CHF \/ Jahr/);
    for (const lang of LANGS) {
      assert.equal(pack[lang].paymentTierLabel === 'Preisstufe wählen', false);
      assert.ok(pack[lang].geoPriceLine.includes('{monthly}'), `${lang}.geoPriceLine`);
      assert.ok(pack[lang].geoPriceLine.includes('{yearly}'), `${lang}.geoPriceLine yearly`);
      assert.ok(pack[lang].paymentCtaSignup, `${lang}.paymentCtaSignup`);
      assert.equal(/gratis|kostenlos|\bfree\b|3 Monate/i.test(pack[lang].paymentCtaLive), false, `${lang}.paymentCtaLive`);
      assert.equal(/Emerging|Developing|Default|Preisstufe/.test(pack[lang].paymentTierLabel), false);
      assert.equal(pack[lang].phone.includes('*'), false, `${lang}.phone`);
      assert.equal(/erforderlich|required|obligatoire/i.test(pack[lang].phone), false, `${lang}.phone required`);
    }
    assert.equal(pack.de.paymentTierLabel, 'Land');
    assert.equal(pack.ru.paymentCtaLive, 'Оплатить подписку');
    assert.equal(pack.ja.paymentCtaLive, 'サブスクリプションを支払う');
  });

  it('keeps partner-werden coherent and mirrors public assets', () => {
    const page = read('partner-werden.html');
    assert.equal(page, read('public/partner-werden.html'));
    assert.equal(page.includes('Gratis'), false);
    assert.equal(page.includes('Gratuit'), false);
    assert.equal(/\bFree\b/.test(page), false);
    assert.equal(page.includes('Danach'), false);
    assert.equal(page.includes('100% jedes Deals'), false);
    assert.match(page, /mindestens CHF 5, höchstens CHF 99/);
    assert.equal(read('i18n.js'), read('public/i18n.js'));
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    assert.equal(read('rovgo-ds.css'), read('public/rovgo-ds.css'));
    assert.equal(read('rovgo-v7-enterprise.js'), read('public/rovgo-v7-enterprise.js'));
    assert.equal(read('sw.js'), read('public/sw.js'));
  });
});
