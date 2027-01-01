import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import vm from 'node:vm';

import { onRequest as middleware } from '../functions/_middleware.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['de', 'en', 'fr', 'it', 'es', 'ar', 'pt', 'tr', 'nl', 'pl', 'ru', 'uk', 'zh', 'ja', 'ko', 'hi', 'sv', 'el', 'sq', 'id'];
const TOP9 = ['F', 'O', 'H', 'K', 'M', 'N', 'R', 'I', 'ROVGO'];
const ALL23 = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'ROVGO'];
const FORBIDDEN = /\b(competitor|comparis|ofri|homegate|local\.ch|tutti\.ch|ricardo|anibis)\b/i;

function read(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

function loadI18n() {
  const sandbox = { window: {} };
  vm.runInNewContext(read('i18n.js'), sandbox);
  return sandbox.window.ROVGO_I18N;
}

function loadEfz() {
  const sandbox = { window: {}, console };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(read('efz-eba-data.js'), sandbox);
  return sandbox.window.ROVGO_EFZ_EBA;
}

describe('top 9 sectors, human-first cards, and expandable remainder', () => {
  it('uses the new homepage identity in all 20 language packs', () => {
    const pack = loadI18n();
    assert.equal(pack.de.title, 'Direkt finden. Sofort abschliessen.');
    assert.equal(pack.en.title, 'Find directly. Close immediately.');
    assert.equal(pack.ar.title, 'اعثر مباشرة. أنجز فورًا.');
    for (const lang of LANGS) {
      assert.ok(pack[lang].title, `${lang}.title`);
      assert.ok(pack[lang].sub1, `${lang}.sub1`);
      assert.doesNotMatch(pack[lang].title, /<br>/i, lang);
    }
    assert.equal(read('i18n.js'), read('public/i18n.js'));
  });

  it('localizes the commission badge in all 20 languages in a fixed order', () => {
    const pack = loadI18n();
    assert.equal(pack.de.heroCompensationBadge, '0% Provision • Freie Wahl • 5% Provision');
    assert.equal(pack.en.heroCompensationBadge, '0% Commission • Free Choice • 5% Commission');
    assert.equal(pack.ar.heroCompensationBadge, '0% عمولة • حرية الاختيار • 5% عمولة');
    for (const lang of LANGS) {
      assert.match(pack[lang].heroCompensationBadge, /^0% .+ • .+ • 5% .+$/u, lang);
    }
    const index = read('index.html');
    assert.match(index, /id="topTagline" dir="ltr"/);
    assert.match(index, /data-i18n="heroCompensationBadge"/);
  });

  it('keeps all 23 NOGA cards in the DOM with 9 visible and 14 expandable', () => {
    const index = read('index.html');
    const topBlock = index.match(/id="categories">([\s\S]*?)<\/div>\s*<div class="sectors-toggle-wrap">/);
    const moreBlock = index.match(/id="sectorsMore"[^>]*>([\s\S]*?)<\/div>\s*<\/div>\s*<section class="rovgo-ai"/);
    assert.ok(topBlock, 'top sector grid missing');
    assert.ok(moreBlock, 'expandable sector grid missing');
    const topCodes = [...topBlock[1].matchAll(/data-noga="([^"]+)"/g)].map((m) => m[1]);
    const moreCodes = [...moreBlock[1].matchAll(/data-noga="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(topCodes, TOP9);
    assert.equal(moreCodes.length, 14);
    assert.deepEqual([...topCodes, ...moreCodes].sort(), [...ALL23].sort());
    assert.match(index, /id="sectorsToggle"/);
    assert.match(index, /Alle 23 Branchen anzeigen \(\+14\)/);
    assert.equal(index.includes('Beruf suchen'), false);
    assert.equal((index.match(/<div class="card" data-noga=/g) || []).length, 23);
    for (const code of ALL23) {
      assert.match(index, new RegExp(`data-noga="${code}"`));
    }
    assert.match(index, /data-i18n="human_F">Baugewerbe &amp; Handwerk</);
    assert.match(index, /data-i18n="nogaLine_F">NOGA F · Baugewerbe \/ Bau</);
    assert.match(index, /data-i18n="human_O">Reinigung &amp; Hauswartung</);
    assert.match(index, /data-i18n="nogaLine_R">NOGA R · Gesundheits- und Sozialwesen</);
    assert.match(index, /data-i18n="human_OTHER">Sonstiges &amp; Individuelle Projekte</);
    assert.match(read('rovgo-ds.css'), /\.sector-grid \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  });

  it('localizes human titles, official NOGA lines, and the expand toggle in 20 languages', () => {
    const pack = loadI18n();
    for (const lang of LANGS) {
      for (const key of ['sectorsShowAll', 'sectorsShowLess', 'human_F', 'human_O', 'human_H', 'human_K', 'human_M', 'human_N', 'human_R', 'human_I', 'human_T', 'nogaLine_F', 'nogaLine_R']) {
        assert.ok(pack[lang][key], `${lang}.${key}`);
      }
      assert.match(pack[lang].nogaLine_R, /NOGA R/);
      assert.equal(pack[lang].nogaLine_R.includes('NOGA Q'), false);
    }
    assert.equal(pack.de.human_F, 'Baugewerbe & Handwerk');
    assert.equal(pack.de.nogaLine_O, 'NOGA O · Sonstige wirtschaftliche Dienstleistungen');
  });
});

describe('fast unified search and official EFZ/EBA professions', () => {
  it('searches all 23 sectors, EFZ/EBA professions, umlauts, and synonyms under 8 results', () => {
    const api = loadEfz();
    assert.equal(read('efz-eba-data.js'), read('public/efz-eba-data.js'));
    assert.equal(api.SECTORS.length, 23);
    const health = api.search('Gesundheitswesen');
    assert.ok(health.some((item) => item.noga === 'R'));
    assert.equal(health.some((item) => item.noga === 'Q' && /Gesundheit/.test(item.title + item.official)), false);
    const electrician = api.search('Elektriker');
    assert.ok(electrician.length > 0 && electrician.length <= 8);
    assert.ok(electrician.some((item) => item.noga === 'F' && /Elektroinstallateur/.test(item.title)));
    assert.ok(api.search('plumber').some((item) => item.synonyms.includes('plumber')));
    const umlaut = api.search('Gartner');
    assert.ok(umlaut.some((item) => /Gärtner/.test(item.title) || item.noga === 'A'));
    const arabic = api.search('كهربائي');
    assert.ok(arabic.some((item) => item.noga === 'F'));
    const cleaning = api.search('تنظيف');
    assert.ok(cleaning.some((item) => item.noga === 'O'));
    const moving = api.search('Umzug');
    assert.ok(moving.some((item) => item.noga === 'H'));
    const it = api.search('Informatiker');
    assert.ok(it.some((item) => item.noga === 'K'));
    const samples = [];
    for (let i = 0; i < 7; i += 1) {
      const started = process.cpuUsage();
      api.search('Sanitaer');
      const elapsed = process.cpuUsage(started);
      samples.push((elapsed.user + elapsed.system) / 1000);
    }
    samples.sort((a, b) => a - b);
    const medianMs = samples[3];
    assert.ok(medianMs < 50, `median search CPU time was ${medianMs}ms`);
  });

  it('wires Suchen, Enter, URL q, profession autocomplete, and JSON-LD/llms coverage', () => {
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    assert.match(index, /id="mainSearchBtn"/);
    assert.match(index, /id="professionInput"/);
    assert.match(index, /id="preferEfzEba"/);
    assert.match(index, /src="\/efz-eba-data\.js\?v=20261229m" defer/);
    assert.match(index, /Elektroinstallateur\/in EFZ/);
    assert.match(homepage, /runUnifiedSearch/);
    assert.match(homepage, /mainSearchBtn/);
    assert.match(homepage, /e\.key === "Enter"/);
    assert.match(homepage, /80/);
    assert.match(read('efz-eba-data.js'), /gesundheitswesen/);
    assert.equal(homepage.includes('{name: "Gesundheitswesen", code: "Q"}'), false);
    assert.equal(homepage.includes('code: "Q"'), false);
    assert.match(read('rovgo-engine.js'), /ROVGO_runUnifiedSearch/);
    assert.match(read('llms.txt'), /EFZ and EBA/);
    assert.match(read('llms-full.txt'), /EFZ and EBA/);
    assert.match(homepage, /function openSectorProfessionPicker/);
    assert.match(homepage, /openSectorProfessionPicker\(code\)/);
    assert.match(homepage, /professionsForSector/);
    assert.match(homepage, /localeCompare/);
    assert.match(homepage, /profession-list-heading/);
    assert.match(homepage, /ArrowDown/);
    assert.match(homepage, /ArrowUp/);
    assert.equal(homepage.includes('if (search) {\n                search.value = query;'), false);
    assert.match(homepage, /openSectorProfessionPicker\(code\);/);
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    const efz = loadEfz();
    const sectorF = efz.professionsForSector('F').map((job) => job.title).sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' }));
    assert.ok(sectorF.length > 8);
    assert.ok(sectorF.every((title) => /EFZ|EBA/.test(title)));
    const pack = loadI18n();
    for (const lang of LANGS) {
      assert.ok(pack[lang].human_F, lang + '.human_F');
      assert.ok(pack[lang].sectorMoreChip, lang + '.sectorMoreChip');
    }
    for (const lang of LANGS) {
      for (const key of ['professionLabel', 'preferEfzEba', 'searchNoMatch', 'searchApplied']) {
        assert.ok(pack[lang][key], `${lang}.${key}`);
      }
    }
  });
});

describe('form UX cleanup and zero repetition', () => {
  it('keeps two top tabs, one launch badge, and the nDSG notice only in the footer', () => {
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    assert.equal((index.match(/class="tri-tab(?: |")/g) || []).length, 2);
    assert.match(index, /id="tabAnfrage"[\s\S]*Anfrage senden/);
    assert.match(index, /id="tabAnmeldung"[\s\S]*Für Unternehmen &amp; Privat/);
    assert.equal(index.includes('id="tabSchnell"'), false);
    assert.equal(index.includes('Schnell anfragen'), false);
    assert.match(index, /data-account="private"/);
    assert.match(index, /data-account="company"/);
    assert.match(read('rovgo-ds.css'), /\.tri-tabs \{\s*display: grid;\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(homepage, /const order = \["anfrage", "anmeldung"\]/);
    assert.equal((index.match(/data-i18n="launchBadge"/g) || []).length, 1);
    assert.match(index, /id="founderSpotsLive" data-i18n="launchBadge">Offizieller Start: Januar 2027</);
    assert.equal(index.includes('Noch 199 von 199 Gründerplätzen frei'), false);
    assert.match(homepage, /\["founderSpotsLiveModal"\]/);
    assert.equal(homepage.includes('["founderSpotsLive", "founderSpotsLiveModal"]'), false);
    assert.equal((index.match(/data-i18n="privacy"/g) || []).length, 1);
    assert.match(index, /<footer>[\s\S]*data-i18n="privacy"/);
    const pack = loadI18n();
    assert.match(index, /id="headerSignupCta" data-i18n="partner">Partner werden</);
    assert.match(index, /id="headerSignupCta"[^>]*js-partner-cta|class="btn-partner js-partner-cta" id="headerSignupCta"/);
    assert.match(index, /<footer>[\s\S]*data-i18n="partner">Partner werden</);
    assert.equal(pack.de.partner, 'Partner werden');
    assert.equal(pack.en.partner, 'Become a Partner');
    assert.equal(pack.ar.partner, 'كن شريكًا');
    assert.equal(pack.de.tabFreeSignup, 'Für Unternehmen & Privat');
    assert.equal(pack.en.tabFreeSignup, 'For Business & Private');
    assert.equal(pack.ar.tabFreeSignup, 'للشركات والأفراد');
    for (const lang of LANGS) {
      assert.ok(pack[lang].partner, `${lang}.partner`);
      assert.ok(pack[lang].tabFreeSignup, `${lang}.tabFreeSignup`);
      assert.ok(pack[lang].earningModel, `${lang}.earningModel`);
    }
    assert.equal(pack.de.launchBadge, 'Offizieller Start: Januar 2027');
    assert.equal(pack.en.launchBadge, 'Official Launch: January 2027');
    assert.equal(pack.ar.launchBadge, 'الافتتاح الرسمي: يناير 2027');
    assert.equal(pack.fr.launchBadge, 'Lancement officiel : janvier 2027');
    assert.equal(pack.it.launchBadge, 'Lancio ufficiale: gennaio 2027');
    for (const lang of LANGS) {
      assert.ok(pack[lang].launchBadge, `${lang}.launchBadge`);
    }
  });

  it('uses two account buttons, one globe, no Dorf field, and house number 13', () => {
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    const engine = read('rovgo-engine.js');
    assert.match(index, /data-account="private"/);
    assert.match(index, /data-account="company"/);
    assert.equal(index.includes('id="accountTypeSelect" value=""'), true);
    assert.equal(index.includes('<select name="accountType"'), false);
    assert.equal(index.includes('name="village"'), false);
    assert.equal(index.includes('>Dorf<'), false);
    assert.match(index, /data-i18n="cityOrTown">Ort \/ Stadt</);
    assert.match(index, /data-i18n="streetAndNumber">Strasse \+ Nr\.</);
    assert.equal(index.includes('Kostenlos &amp; unverbindlich'), false);
    assert.match(homepage, /Koppigenstrasse 13/);
    assert.match(homepage, /data-legal-address>Koppigenstrasse 13, 3427 Utzenstorf/);
    assert.match(engine, /🌍/);
    assert.match(engine, /combo-toggle/);
    assert.equal(engine.includes('decorated = "🌍 " + current'), false);
    const pack = loadI18n();
    for (const lang of LANGS) {
      for (const key of ['private', 'company', 'formTrustNote', 'cityOrTown', 'tabSignupSubtitle', 'tabQuickSubtitle', 'tabRequestSubtitle']) {
        assert.ok(pack[lang][key], `${lang}.${key}`);
      }
    }
  });
});

describe('footer, modal, standorte, cache, and mirrors', () => {
  it('keeps one dark footer with rovgo.com and removes duplicate modal support copy', () => {
    const index = read('index.html');
    assert.equal((index.match(/<footer>/g) || []).length, 1);
    assert.match(index, /rovgo\.ch · rovgo\.com/);
    assert.match(index, /TWINT/);
    assert.match(index, /PostFinance/);
    assert.match(index, /Koppigenstrasse 13, 3427 Utzenstorf, Schweiz/);
    assert.equal(index.includes('Schnelle Hilfe'), false);
    assert.equal(index.includes('paymentHerzensprojektLink'), false);
    assert.equal(index.includes('Weltweit & sicher abschliessen'), false);
    assert.match(read('rovgo-v7-enterprise.js'), /FEATURED_CITY_COUNT = 10/);
    assert.match(read('rovgo-v7-enterprise.js'), /moreCities/);
    assert.match(read('rovgo-v7-enterprise.js'), /rovgo-city-extra/);
  });

  it('ships network-first SW, no-store homepage headers, and identical public mirrors', async () => {
    const sw = read('sw.js');
    const headers = read('_headers');
    assert.equal(sw, read('public/sw.js'));
    assert.equal(headers, read('public/_headers'));
    assert.match(sw, /rovgo-v31-pwa/);
    assert.match(sw, /self\.skipWaiting\(\)/);
    assert.match(sw, /self\.clients\.claim\(\)/);
    assert.match(sw, /endsWith\("\.css"\)/);
    assert.match(headers, /\/\n  Cache-Control: no-cache, no-store, must-revalidate\n  CDN-Cache-Control: no-store/);
    assert.match(headers, /\/index\.html\n  Cache-Control: no-cache, no-store, must-revalidate\n  CDN-Cache-Control: no-store/);
    assert.match(headers, /\/sw\.js\n  Cache-Control: no-cache, no-store, must-revalidate\n  CDN-Cache-Control: no-store/);
    assert.match(read('rovgo-live-update.js'), /controllerchange/);
    assert.equal(read('i18n.js'), read('public/i18n.js'));
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    assert.equal(read('rovgo-engine.js'), read('public/rovgo-engine.js'));
    assert.equal(read('rovgo-v7-enterprise.js'), read('public/rovgo-v7-enterprise.js'));
    assert.equal(read('efz-eba-data.js'), read('public/efz-eba-data.js'));
    assert.equal(existsSync(join(ROOT, 'public/index.html')), false);
    assert.equal(existsSync(join(ROOT, 'ads.txt')), true);
    assert.equal(existsSync(join(ROOT, 'public/ads.txt')), false);
    assert.equal(FORBIDDEN.test(read('index.html') + read('i18n.js') + read('efz-eba-data.js')), false);
    assert.match(read('i18n.js'), /منصة السويسرى/);

    const home = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/'),
      next: async () => new Response('home', { status: 200 })
    });
    assert.equal(home.headers.get('Cache-Control'), 'no-cache, no-store, must-revalidate');
    assert.equal(home.headers.get('CDN-Cache-Control'), 'no-store');

    const homeHead = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/', { method: 'HEAD' }),
      next: async () => new Response(null, { status: 200 })
    });
    assert.equal(homeHead.headers.get('Cache-Control'), 'no-cache, no-store, must-revalidate');

    const indexHtml = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/index.html'),
      next: async () => new Response('home', { status: 200 })
    });
    assert.equal(indexHtml.headers.get('Cache-Control'), 'no-cache, no-store, must-revalidate');
  });
});
