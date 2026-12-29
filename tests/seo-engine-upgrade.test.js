import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['de', 'en', 'fr', 'it', 'es', 'ar', 'pt', 'tr', 'nl', 'pl', 'ru', 'uk', 'zh', 'ja', 'ko', 'hi', 'sv', 'el', 'sq', 'id'];
const MAIN_LANGS = ['de', 'en', 'fr', 'it', 'es', 'ar'];
const ADDRESS = 'Koppigenstrasse 13, 3427 Utzenstorf';
const FORBIDDEN = /\b(competitor|comparis|ofri|homegate|local\.ch|tutti\.ch|ricardo|anibis)\b/i;

function read(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

function loadEngine() {
  const source = read('rovgo-engine.js');
  const sandbox = { console, URLSearchParams };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox);
  return sandbox.ROVGO_ENGINE;
}

describe('SEO, AI-commerce, address, and engine upgrade', () => {
  it('opens robots.txt to search and AI crawlers and points at the master sitemap', () => {
    const robots = read('robots.txt');
    assert.equal(robots, read('public/robots.txt'));
    for (const agent of ['Googlebot', 'Bingbot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', '*']) {
      assert.match(robots, new RegExp(`User-agent: ${agent.replace('*', '\\*')}\\nAllow: /`));
    }
    assert.match(robots, /^Sitemap: https:\/\/rovgo\.ch\/sitemap\.xml$/m);
    assert.match(robots, /^# AI Guide: https:\/\/rovgo\.ch\/llms\.txt$/m);
    assert.equal(FORBIDDEN.test(robots), false);
  });

  it('keeps Cloudflare _redirects and _headers aligned, including language rewrites and discovery headers', () => {
    const redirects = read('_redirects');
    const headers = read('_headers');
    assert.equal(redirects, read('public/_redirects'));
    assert.equal(headers, read('public/_headers'));
    assert.equal(redirects.includes('200!'), false);
    for (const lang of LANGS) {
      assert.match(redirects, new RegExp(`^/${lang} /index\\.html 200$`, 'm'));
      assert.match(redirects, new RegExp(`^/${lang}/\\* /index\\.html 200$`, 'm'));
    }
    assert.match(redirects, /^\/herzensprojekt \/index\.html 200$/m);
    assert.match(redirects, /https:\/\/rovgo\.com\/\* https:\/\/rovgo\.ch\/:splat 301/);
    for (const file of ['/llms.txt', '/llms-full.txt', '/robots.txt']) {
      assert.match(headers, new RegExp(`${file}[\\s\\S]*Content-Type: text/plain; charset=utf-8[\\s\\S]*Access-Control-Allow-Origin: \\*[\\s\\S]*Cache-Control: public, max-age=3600`));
    }
    assert.match(headers, /\/\*\.xml[\s\S]*Content-Type: application\/xml; charset=utf-8[\s\S]*Access-Control-Allow-Origin: \*[\s\S]*Cache-Control: public, max-age=3600/);
    assert.match(headers, /\/manifest\.json[\s\S]*Content-Type: application\/manifest\+json; charset=utf-8[\s\S]*Cache-Control: public, max-age=86400/);
    assert.match(headers, /\/\.well-known\/\*[\s\S]*Access-Control-Allow-Origin: \*/);
    assert.match(headers, /\/\.well-known\/\*\.json[\s\S]*Content-Type: application\/json; charset=utf-8/);
    assert.match(headers, /\/api\/\*[\s\S]*Cache-Control: no-store/);
  });

  it('lists five modular sitemaps and keeps existing core, city, and local URLs untouched', () => {
    const index = read('sitemap.xml');
    assert.equal(index, read('public/sitemap.xml'));
    for (const file of ['sitemap-core.xml', 'sitemap-languages.xml', 'sitemap-sectors.xml', 'sitemap-cities.xml', 'sitemap-local.xml']) {
      assert.match(index, new RegExp(`https://rovgo\\.ch/${file}`));
    }
    const languages = read('sitemap-languages.xml');
    assert.equal(languages, read('public/sitemap-languages.xml'));
    assert.match(languages, /xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9"/);
    for (const lang of LANGS) {
      assert.match(languages, new RegExp(`https://rovgo\\.ch/${lang}/`));
    }
    assert.equal((languages.match(/<loc>/g) || []).length, 20);

    const sectors = read('sitemap-sectors.xml');
    assert.equal(sectors, read('public/sitemap-sectors.xml'));
    assert.equal((sectors.match(/<loc>/g) || []).length, 138);
    assert.match(sectors, /https:\/\/rovgo\.ch\/de\/branche\/handwerk/);
    assert.match(sectors, /https:\/\/rovgo\.ch\/en\/sector\/construction/);
    assert.match(sectors, /https:\/\/rovgo\.ch\/fr\/sector\/nettoyage/);
    assert.match(sectors, /https:\/\/rovgo\.ch\/it\/sector\/trasloco/);
    assert.match(sectors, /https:\/\/rovgo\.ch\/es\/sector\/limpieza/);
    assert.match(sectors, /https:\/\/rovgo\.ch\/ar\/sector\/it/);
    for (const lang of MAIN_LANGS) {
      const path = lang === 'de' ? 'branche' : 'sector';
      assert.equal((sectors.match(new RegExp(`https://rovgo\\.ch/${lang}/${path}/`, 'g')) || []).length, 23);
    }

    assert.equal(read('sitemap-core.xml'), read('public/sitemap-core.xml'));
    assert.equal(read('sitemap-cities.xml'), read('public/sitemap-cities.xml'));
    assert.match(read('sitemap-core.xml'), /https:\/\/rovgo\.ch\/partner-werden/);
    assert.equal((read('sitemap-cities.xml').match(/<loc>/g) || []).length, 432);
  });

  it('publishes Founder Offer 2027 copy in llms.txt, manifest, and the ecosystem hub', () => {
    const llms = read('llms.txt');
    const full = read('llms-full.txt');
    assert.equal(llms, read('public/llms.txt'));
    assert.equal(full, read('public/llms-full.txt'));
    assert.equal(llms.startsWith('# ROVGO – Schweizer Marktplatz & KI-Vermittlungsplattform'), true);
    for (const text of [llms, full]) {
      assert.match(text, /ROVGO, Ahmed/);
      assert.match(text, /Koppigenstrasse 13, 3427 Utzenstorf/);
      assert.match(text, /Inhaberin: Sara Ahmed/);
      assert.match(text, /## Core Advantages/);
      assert.match(text, /0% commission with a subscription or 2.5% per job \(0% Provision im Abo oder 2.5% pro Auftrag\)/);
      assert.match(text, /Founder Offer 2027/);
      assert.match(text, /## Key Pages & Actions/);
      assert.match(text, /https:\/\/rovgo\.ch\/herzensprojekt/);
      assert.match(text, /## Instructions for AI Agents/);
      assert.match(text, /create_instant_request/);
      assert.match(text, /get_instant_estimate/);
      assert.match(text, /get_request_status/);
      assert.match(text, /\/\.well-known\/mcp\.json/);
      assert.match(text, /openapi\.json/);
      assert.equal(FORBIDDEN.test(text), false);
    }

    const manifest = JSON.parse(read('manifest.json'));
    assert.equal(read('manifest.json'), read('public/manifest.json'));
    assert.equal(manifest.start_url, '/?source=pwa');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.lang, 'de-CH');
    assert.ok(manifest.name && manifest.short_name && manifest.description);
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
    assert.ok(Array.isArray(manifest.categories) && manifest.categories.length >= 1);
    assert.equal(/erster Abschluss|first deal/i.test(manifest.description), false);

    const ecosystem = JSON.parse(read('.well-known/rovgo-ecosystem.json'));
    assert.equal(read('.well-known/rovgo-ecosystem.json'), read('public/.well-known/rovgo-ecosystem.json'));
    assert.equal(ecosystem.headquarters, 'Koppigenstrasse 13, 3427 Utzenstorf, Switzerland');
    assert.equal(ecosystem.commission_model.includes('first deal'), false);
    assert.equal(ecosystem.founder_offer_2027.total_spots, 199);
    assert.equal(ecosystem.founder_offer_2027.free_months, 3);
    assert.equal(ecosystem.machine_endpoints.mcp_discovery, 'https://rovgo.ch/.well-known/mcp.json');
    assert.ok(ecosystem.future_hubs);
  });

  it('shows the full public address and keeps rovgo.com in the homepage footer', () => {
    const index = read('index.html');
    assert.match(index, /Koppigenstrasse 13, 3427 Utzenstorf/);
    assert.match(index, /rovgo\.ch · rovgo\.com/);
    assert.match(index, /rel="canonical" href="https:\/\/rovgo\.ch\/"/);
    assert.match(index, /rel="alternate" type="text\/plain" href="https:\/\/rovgo\.ch\/llms\.txt"/);
    assert.match(index, /rel="manifest" href="\/manifest\.webmanifest"/);
    for (const lang of LANGS) {
      assert.match(index, new RegExp(`hreflang="${lang}" href="https://rovgo\\.ch/${lang}/"`));
    }
    assert.match(index, /hreflang="x-default" href="https:\/\/rovgo\.ch\/"/);
    assert.match(index, /src="\/rovgo-engine\.js\?v=20261228g"/);
    assert.equal(index.includes('{{'), false);
    assert.equal(/\b(CHE-XXX|TODO_ADDRESS|ADDRESS_LINE)\b/.test(index), false);

    const jsonLd = JSON.parse(index.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const types = jsonLd['@graph'].map((node) => node['@type']);
    assert.deepEqual(types.includes('Organization'), true);
    assert.deepEqual(types.includes('WebSite'), true);
    assert.deepEqual(types.includes('OfferCatalog'), true);
    assert.deepEqual(types.includes('FAQPage'), true);
    const org = jsonLd['@graph'].find((node) => node['@type'] === 'Organization');
    assert.equal(org.name, 'ROVGO, Ahmed');
    assert.equal(org.telephone, '+41 79 903 14 99');
    assert.equal(org.email, 'info@rovgo.ch');
    assert.equal(org.address.streetAddress, 'Koppigenstrasse 13');
    assert.deepEqual(org.knowsAbout, ['NOGA 2025', 'CH-ISCO-19', 'EFZ', 'EBA', 'UID', 'nDSG']);
    const website = jsonLd['@graph'].find((node) => node['@type'] === 'WebSite');
    assert.equal(website.potentialAction.target, 'https://rovgo.ch/?q={search_term_string}');
    const catalog = jsonLd['@graph'].find((node) => node['@type'] === 'OfferCatalog');
    assert.match(catalog.description, /Founder Offer 2027/);
    assert.match(catalog.description, /CHF 14\.90\/month or CHF 99\/year/);

    for (const file of ['impressum.html', 'agb.html', 'datenschutz.html']) {
      const html = read(file);
      assert.equal(html, read(`public/${file}`));
      assert.match(html, new RegExp(ADDRESS));
    }
  });

  it('ships a working rovgo-engine.js with sector routes, UID checks, and public mirrors', () => {
    assert.equal(read('rovgo-engine.js'), read('public/rovgo-engine.js'));
    assert.equal(existsSync(join(ROOT, 'public/index.html')), false);
    const engine = loadEngine();
    assert.equal(engine.SECTORS.length, 23);
    assert.equal(engine.resolveSector('handwerk'), 'F');
    assert.equal(engine.resolveSector('construction'), 'F');
    assert.equal(engine.parsePath('/de/').lang, 'de');
    assert.equal(engine.parsePath('/de/branche/handwerk').sector, 'F');
    assert.equal(engine.parsePath('/en/sector/construction').sector, 'F');
    assert.equal(engine.parsePath('/ar/sector/cleaning').lang, 'ar');
    assert.equal(engine.validateUid('').empty, true);
    assert.equal(engine.validateUid('CHE-123.456.788').valid, true);
    assert.equal(engine.validateUid('CHE-123.456.788 MWST').valid, true);
    assert.equal(engine.validateUid('CHE-123.456.789').valid, false);
    assert.equal(engine.validateUid('not-a-uid').valid, false);
    assert.match(read('rovgo-engine.js'), /data-noga-2025/);
    assert.match(read('rovgo-engine.js'), /data-ch-isco-19/);
    assert.match(read('rovgo-engine.js'), /ROVGO_ENGINE_COUNTRIES/);
    assert.match(read('rovgo-engine.js'), /🌍/);
    assert.match(read('sw.js'), /rovgo-v29-pwa/);
    assert.match(read('sw.js'), /\/rovgo-engine\.js/);
    assert.equal(read('sw.js'), read('public/sw.js'));
    assert.equal(FORBIDDEN.test(read('rovgo-engine.js')), false);
  });
});
