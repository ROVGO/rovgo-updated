import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  EXISTING_FEATURED_LOCAL_PATHS,
  allLocalLandingPaths,
  LOCAL_CITIES_FR,
  LOCAL_CITIES_IT,
  LOCAL_SERVICES_FR,
  LOCAL_SERVICES_IT,
  parseLocalLandingSlug
} from '../functions/_lib/local-pages.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestGet as landingGet } from '../functions/[slug].js';
import { onRequestGet as sitemapLocalGet } from '../functions/sitemap-local.xml.js';
import { createEnv } from './d1-mock.js';

const CACHE_CONTROL = 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400';
const FORBIDDEN = /\b(competitor|comparis|ofri|homegate|local\.ch|tutti\.ch|ricardo|anibis)\b/i;

async function getLanding(slug) {
  const pending = [];
  const response = await landingGet({
    env: createEnv(),
    params: { slug },
    request: new Request(`https://rovgo.ch/${slug}`),
    next: async () => new Response('passthrough', { status: 200 }),
    waitUntil(promise) { pending.push(Promise.resolve(promise)); }
  });
  await Promise.all(pending);
  return response;
}

function jsonLdFrom(html) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match, 'JSON-LD script missing');
  return JSON.parse(match[1]);
}

describe('multilingual local SEO pages', () => {
  it('keeps all 36 existing German local URLs on 200 with German copy', async () => {
    assert.equal(EXISTING_FEATURED_LOCAL_PATHS.length, 36);
    for (const path of EXISTING_FEATURED_LOCAL_PATHS) {
      const slug = path.slice(1);
      const response = await getLanding(slug);
      const html = await response.text();
      assert.equal(response.status, 200, path);
      assert.match(html, /<html lang="de">/);
      assert.match(html, new RegExp(`rel="canonical" href="https://rovgo.ch/${slug}"`));
      assert.match(html, /0% Provision im Abo oder 5% pro Auftrag ohne Abo/);
      assert.match(html, /Sofort anfragen/);
      assert.match(html, /Erster Abschluss|erster Abschluss/);
      assert.equal(FORBIDDEN.test(html), false, path);
    }
  });

  it('serves new German hub pages for Zug, Thun, Chur, and Schaffhausen', async () => {
    for (const slug of ['reinigung-zug', 'umzug-thun', 'elektriker-chur', 'maler-schaffhausen']) {
      const response = await getLanding(slug);
      const html = await response.text();
      assert.equal(response.status, 200, slug);
      assert.match(html, /<html lang="de">/);
      assert.match(html, new RegExp(`rel="canonical" href="https://rovgo.ch/${slug}"`));
      assert.equal(response.headers.get('Cache-Control'), CACHE_CONTROL);
    }
  });

  it('serves native French Romandie pages with lang, canonical, JSON-LD, and cache headers', async () => {
    const samples = [
      ['nettoyage-geneve', 'Nettoyage', 'Genève', 'Demander maintenant', '0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement', 'Premier contrat'],
      ['demenagement-lausanne', 'Déménagement', 'Lausanne', 'Demander maintenant', '0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement', 'premier contrat'],
      ['electricien-fribourg', 'Électricien', 'Fribourg', 'Demander maintenant', '0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement', 'premier contrat'],
      ['plombier-neuchatel', 'Sanitaire / Plombier', 'Neuchâtel', 'Demander maintenant', '0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement', 'premier contrat'],
      ['peintre-sion', 'Peintre', 'Sion', 'Demander maintenant', '0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement', 'premier contrat'],
      ['fiduciaire-bienne', 'Fiduciaire', 'Bienne', 'Demander maintenant', '0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement', 'premier contrat']
    ];

    for (const [slug, service, city, cta, commission, firstDeal] of samples) {
      const response = await getLanding(slug);
      const html = await response.text();
      assert.equal(response.status, 200, slug);
      assert.equal(response.headers.get('Cache-Control'), CACHE_CONTROL);
      assert.match(html, /<html lang="fr">/);
      assert.match(html, new RegExp(`rel="canonical" href="https://rovgo.ch/${slug}"`));
      assert.match(html, /property="og:locale" content="fr_CH"/);
      assert.match(html, new RegExp(service.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      assert.match(html, new RegExp(city));
      assert.match(html, new RegExp(cta));
      assert.match(html, new RegExp(commission));
      assert.match(html, new RegExp(firstDeal, 'i'));
      assert.match(html, /partner-werden\?lang=fr/);
      assert.match(html, /lang=fr/);
      assert.match(html, /city=/);
      const jsonLd = jsonLdFrom(html);
      const types = (jsonLd['@graph'] || []).map((node) => node['@type']);
      assert.equal(types.includes('Service'), true, slug);
      assert.equal(types.includes('FAQPage'), true, slug);
      assert.equal(FORBIDDEN.test(html), false, slug);
    }
  });

  it('serves native Italian Ticino pages with lang, canonical, JSON-LD, and cache headers', async () => {
    const samples = [
      ['pulizie-lugano', 'Pulizie', 'Lugano'],
      ['trasloco-bellinzona', 'Trasloco', 'Bellinzona'],
      ['elettricista-locarno', 'Elettricista', 'Locarno'],
      ['idraulico-lugano', 'Idraulico', 'Lugano'],
      ['imbianchino-bellinzona', 'Imbianchino', 'Bellinzona'],
      ['fiduciaria-locarno', 'Fiduciaria', 'Locarno']
    ];

    for (const [slug, service, city] of samples) {
      const response = await getLanding(slug);
      const html = await response.text();
      assert.equal(response.status, 200, slug);
      assert.equal(response.headers.get('Cache-Control'), CACHE_CONTROL);
      assert.match(html, /<html lang="it">/);
      assert.match(html, new RegExp(`rel="canonical" href="https://rovgo.ch/${slug}"`));
      assert.match(html, /property="og:locale" content="it_CH"/);
      assert.match(html, new RegExp(service));
      assert.match(html, new RegExp(city));
      assert.match(html, /Richiedi subito/);
      assert.match(html, /0% di commissione per gli abbonati, o 5% per incarico senza abbonamento/);
      assert.match(html, /[Pp]rimo incarico/);
      assert.match(html, /partner-werden\?lang=it/);
      assert.match(html, /lang=it/);
      assert.match(html, /city=/);
      const jsonLd = jsonLdFrom(html);
      const types = (jsonLd['@graph'] || []).map((node) => node['@type']);
      assert.equal(types.includes('Service'), true, slug);
      assert.equal(types.includes('FAQPage'), true, slug);
      assert.equal(FORBIDDEN.test(html), false, slug);
    }
  });

  it('lists every generated DE, FR, and IT local SEO URL in sitemap-local.xml without duplicates', async () => {
    const pending = [];
    const response = await sitemapLocalGet({
      env: createEnv(),
      waitUntil(promise) { pending.push(Promise.resolve(promise)); }
    });
    await Promise.all(pending);
    const xml = await response.text();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/xml; charset=utf-8');
    assert.equal(response.headers.get('Cache-Control'), CACHE_CONTROL);
    assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
    assert.match(xml, /<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);

    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    assert.equal(locs.length, allLocalLandingPaths().length);
    assert.equal(new Set(locs).size, locs.length);
    assert.equal(allLocalLandingPaths().length, 582);

    for (const path of allLocalLandingPaths()) {
      assert.equal(locs.includes(`https://rovgo.ch${path}`), true, path);
    }
    for (const path of EXISTING_FEATURED_LOCAL_PATHS) {
      assert.equal(locs.includes(`https://rovgo.ch${path}`), true, path);
    }
    for (const city of LOCAL_CITIES_FR) {
      for (const service of LOCAL_SERVICES_FR) {
        const loc = `https://rovgo.ch/${service.slug}-${city.slug}`;
        assert.equal(locs.includes(loc), true, loc);
      }
    }
    for (const city of LOCAL_CITIES_IT) {
      for (const service of LOCAL_SERVICES_IT) {
        const loc = `https://rovgo.ch/${service.slug}-${city.slug}`;
        assert.equal(locs.includes(loc), true, loc);
      }
    }
    for (const path of ['/reinigung-chur', '/umzug-schaffhausen', '/elektriker-zug', '/maler-thun']) {
      assert.equal(locs.includes(`https://rovgo.ch${path}`), true, path);
    }
    assert.match(xml, /<changefreq>weekly<\/changefreq>/);
    assert.match(xml, /<priority>0.8<\/priority>/);
    assert.equal((xml.match(/<url>/g) || []).length, allLocalLandingPaths().length);
  });

  it('does not treat unknown slugs as local SEO pages', async () => {
    assert.equal(parseLocalLandingSlug('reinigung-atlantis'), null);
    assert.equal(parseLocalLandingSlug('nettoyage-bern'), null);
    assert.equal(parseLocalLandingSlug('pulizie-zurich'), null);
    assert.equal(parseLocalLandingSlug('agb'), null);

    const missingFr = await getLanding('nettoyage-atlantis');
    assert.equal(missingFr.status, 404);

    const missingIt = await getLanding('pulizie-atlantis');
    assert.equal(missingIt.status, 404);

    const passthrough = await getLanding('agb');
    assert.equal(passthrough.status, 200);
    assert.equal(await passthrough.text(), 'passthrough');

    const unknown = await getLanding('voellig-unbekannt');
    assert.equal(unknown.status, 200);
    assert.equal(await unknown.text(), 'passthrough');
  });

  it('keeps edge cache headers on multilingual local pages through middleware', async () => {
    const response = await middleware({
      env: {},
      request: new Request('https://rovgo.ch/nettoyage-geneve'),
      next: async () => landingGet({
        env: createEnv(),
        params: { slug: 'nettoyage-geneve' },
        request: new Request('https://rovgo.ch/nettoyage-geneve'),
        next: async () => new Response('passthrough', { status: 200 }),
        waitUntil() {}
      })
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-cache, max-age=0, must-revalidate');
    assert.equal(response.headers.get('CDN-Cache-Control'), 'no-store');
    assert.equal(response.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains; preload');
  });
});
