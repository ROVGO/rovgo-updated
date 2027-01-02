import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('PWA preview fixes', () => {
  it('updates clean pages automatically but preserves edited forms', async () => {
    async function setup() {
      const handlers = {};
      let reloads = 0;
      let notices = 0;
      let checks = 0;
      let interval;
      const document = {
        visibilityState: 'visible',
        addEventListener(type, handler) { handlers[type] = handler; }
      };
      const serviceWorker = {
        controller: {},
        addEventListener(type, handler) { handlers[type] = handler; },
        register: async () => ({ update: async () => { checks++; } })
      };
      const window = {
        location: { reload() { reloads++; } },
        setInterval(handler, delay) { interval = { handler, delay }; },
        dispatchEvent() { notices++; }
      };
      runInNewContext(read('rovgo-live-update.js'), {
        document, navigator: { serviceWorker, onLine: true }, window, Event
      });
      await Promise.resolve();
      return { handlers, interval, counts: () => ({ reloads, notices, checks }) };
    }

    const clean = await setup();
    assert.equal(clean.interval.delay, 30000);
    await clean.interval.handler();
    clean.handlers.controllerchange();
    assert.deepEqual(clean.counts(), { reloads: 1, notices: 0, checks: 1 });

    const edited = await setup();
    edited.handlers.input({ target: { matches: () => true } });
    edited.handlers.controllerchange();
    assert.deepEqual(edited.counts(), { reloads: 0, notices: 1, checks: 0 });
    assert.equal(read('rovgo-live-update.js'), read('public/rovgo-live-update.js'));
  });

  it('uses the network for static assets and falls back to the offline copy', async () => {
    let fetchHandler;
    let offline = false;
    let cached = new Response('old');
    const cache = {
      match: async () => cached.clone(),
      put: async (_request, response) => { cached = response; }
    };
    const self = {
      location: { origin: 'https://rovgo.ch' },
      addEventListener(type, handler) {
        if (type === 'fetch') fetchHandler = handler;
      }
    };
    runInNewContext(read('sw.js'), {
      self, URL, caches: { open: async () => cache },
      fetch: async (_request, options) => {
        assert.equal(options.cache, 'no-cache');
        if (offline) throw new Error('offline');
        return new Response('new');
      }
    });
    const request = new Request('https://rovgo.ch/site.css');
    let result;
    fetchHandler({ request, respondWith(promise) { result = promise; } });
    assert.equal(await (await result).text(), 'new');
    offline = true;
    fetchHandler({ request, respondWith(promise) { result = promise; } });
    assert.equal(await (await result).text(), 'new');
  });

  it('drops the .html rewrites that looped /app and /offline on Cloudflare Pages', () => {
    const redirects = read('_redirects');
    assert.equal(redirects, read('public/_redirects'));
    assert.equal(redirects.includes('/app /app.html 200'), false);
    assert.equal(redirects.includes('/app.html /app.html 200'), false);
    assert.equal(redirects.includes('/offline.html /offline.html 200'), false);
    assert.equal(/^\/.+\.html \/.+\.html 200$/m.test(redirects), false);
  });

  it('precaches clean /app and /offline URLs and falls back to /offline', () => {
    const sw = read('sw.js');
    assert.equal(sw, read('public/sw.js'));
    assert.match(sw, /"\/offline"/);
    assert.match(sw, /"\/app"/);
    assert.equal(sw.includes('"/offline.html"'), false);
    assert.equal(sw.includes('"/app.html"'), false);
    assert.equal(sw.includes('"/index.html"'), false);
    assert.match(sw, /caches\.match\("\/offline"\)/);
  });

  it('keeps 0% together, hides header Partner werden in standalone, and uses the ROVGO App mark', () => {
    const css = read('rovgo-ds.css');
    const index = read('index.html');
    assert.equal(css, read('public/rovgo-ds.css'));
    assert.match(css, /\.tri-tagline-zero \{ white-space: normal; \}/);
    assert.match(index, /id="topTagline" dir="ltr"/);
    assert.match(index, /data-i18n="heroCompensationBadge"/);
    assert.match(css, /#headerSignupCta/);
    assert.match(css, /\.header-actions \.rovgo-app-link/);
    assert.match(css, /\.header-actions \.rovgo-app-link,\s*\.header-actions \.btn-partner,[\s\S]*?min-height: var\(--rg-btn-h\); height: var\(--rg-btn-h\);/);
    assert.match(css, /\.header-actions \.rovgo-app-link \{\s*background: #E60000; color: #ffffff; border: 1px solid #E60000;/);
    assert.match(css, /\.header-actions \.rovgo-app-link:hover \{\s*background: var\(--rg-red-dark\); color: #ffffff; border-color: var\(--rg-red-dark\);/);
    assert.match(css, /\.header-actions \.rovgo-app-link \.rovgo-mark,[\s\S]*?\.header-actions \.rovgo-app-link \.rovgo-mark-suffix \{ color: #ffffff; \}/);
    assert.match(css, /\.rovgo-mark \{/);
    assert.match(css, /\.rovgo-mark-suffix \{ margin-inline-start: 0\.28em; \}/);
    assert.match(index, /href="#partner" class="btn-partner js-partner-cta" id="headerSignupCta" data-i18n="partner">Partner werden</);
    assert.match(index, /href="\/app" class="rovgo-app-link rovgo-app-install" id="rovgoAppInstallHeader"/);
    assert.match(index, /href="\/app" class="rovgo-app-link rovgo-app-install" id="rovgoAppInstallFooter"/);
    assert.match(read('sitemap-core.xml'), /<loc>https:\/\/rovgo\.ch\/app<\/loc>/);
    assert.equal(read('sitemap-core.xml'), read('public/sitemap-core.xml'));
    assert.match(index, /href="\/app" class="rovgo-app-link rovgo-app-install" id="rovgoAppInstallHeader"/);
    assert.match(index, /href="\/app" class="rovgo-app-link rovgo-app-install" id="rovgoAppInstallFooter"/);
    assert.match(index, /id="rovgoIosSheetTitle"><span class="rovgo-mark" data-suffix="App"/);
    assert.match(index, /class="logo header-logo app-official-logo"[^>]*>[\s\S]*\/icons\/rovgo-logo\.svg/);
    assert.match(read('app.html'), /<h1><span class="rovgo-mark" data-suffix="App"/);
    assert.match(read('offline.html'), /class="rovgo-mark" data-suffix="App"/);
    assert.equal(read('app.html'), read('public/app.html'));
    assert.equal(read('offline.html'), read('public/offline.html'));
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    assert.equal(read('rovgo-app-page.js'), read('public/rovgo-app-page.js'));
  });

  it('centers primary headings and action groups without breaking page mirrors', () => {
    const css = read('rovgo-ds.css');
    const partner = read('partner-werden.html');
    assert.equal(css, read('public/rovgo-ds.css'));
    assert.match(css, /main h1,[\s\S]*?main h2,[\s\S]*?main h3,[\s\S]*?text-align: center;/);
    assert.match(css, /\.form-actions,[\s\S]*?\.modal-actions,[\s\S]*?justify-content: center;/);
    assert.match(css, /:focus-visible[\s\S]*?outline: 3px solid/);
    assert.match(css, /\.header-actions \.rovgo-app-link,[\s\S]*?white-space: normal;/);
    assert.match(css, /Responsive polish across phone, tablet, laptop and desktop/);
    assert.match(css, /@media \(max-width: 768px\)[\s\S]*?\.header-inner \{ flex-wrap: wrap;/);
    assert.match(css, /@media \(max-width: 640px\)[\s\S]*?\.main-search \{ width: 100%;/);
    assert.match(css, /@media \(max-width: 390px\)[\s\S]*?\.mobile-sticky/);
    assert.match(partner, /\.hero \{[^}]*text-align: center;/);
    assert.match(partner, /button\.submit \{[^}]*margin: 16px auto 0;/);
    assert.match(partner, /\.pay \{[^}]*justify-content: center;/);
    assert.equal(partner, read('public/partner-werden.html'));
  });

  it('renders hero sentence periods as square red dots and a reusable heading accent', () => {
    const css = read('rovgo-ds.css');
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    assert.match(css, /\.hero-period \{/);
    assert.match(css, /\.hero \.hero-title \{[\s\S]*color: #E05A50;/);
    assert.match(css, /\.hero-period \{[\s\S]*background: #E60000;/);
    assert.match(css, /\.heading-accent \{[\s\S]*width: 48px; height: 3px;/);
    assert.match(css, /\.hero > \.heading-accent \{\s*width: 72px; height: 4px;/);
    assert.match(index, /class="heading-accent"/);
    assert.match(index, /aria-label="Direkt finden\. Sofort abschliessen\."/);
    assert.match(index, /<span class="hero-period">\.<\/span>/);
    assert.match(homepage, /function decorateHeroTitle/);
    assert.match(homepage, /hero-period/);
    assert.equal(homepage, read('public/rovgo-homepage.js'));
    assert.equal(css, read('public/rovgo-ds.css'));
  });

  it('highlights and centers the referral card and its Partner werden CTA', () => {
    const css = read('rovgo-ds.css');
    const referral = read('rovgo-v6-hypergrowth.js');
    assert.match(css, /#rovgo-referral-hub \{[\s\S]*border: 2px solid var\(--rg-red-soft\)/);
    assert.match(css, /#rovgo-ref-become \{ display: flex; width: fit-content; margin: 16px auto 0; \}/);
    assert.match(referral, /border: 2px solid #E05A50;/);
    assert.match(referral, /#rovgo-ref-become \{ display: flex; width: fit-content; margin: 16px auto 0; \}/);
    assert.match(referral, /accent\.className = "heading-accent"/);
    assert.match(referral, /partnerBtn\.className = "btn-primary"/);
    assert.equal(css, read('public/rovgo-ds.css'));
    assert.equal(referral, read('public/rovgo-v6-hypergrowth.js'));
  });

  it('places the heading accent under section titles without changing heading colour or adding dots', () => {
    const index = read('index.html');
    const app = read('app.html');
    const growth = read('rovgo-v6-hypergrowth.js');
    assert.equal((index.match(/class="heading-accent/g) || []).length, 8);
    assert.match(index, /id="providerHeading"[\s\S]*?<span class="heading-accent" aria-hidden="true"><\/span>/);
    assert.match(index, /id="rovgoAiTitle"[\s\S]*?<span class="heading-accent heading-accent-start"/);
    assert.match(index, /data-i18n="faqTitle"[\s\S]*?<span class="heading-accent" aria-hidden="true"><\/span>/);
    assert.match(index, /data-i18n="herzensTitle"[\s\S]*?<span class="heading-accent"/);
    assert.match(index, /data-i18n="reviewTitle"[\s\S]*?<span class="heading-accent"/);
    assert.match(index, /data-i18n="trackTitle"[\s\S]*?<span class="heading-accent"/);
    assert.match(app, /data-suffix="App"[\s\S]*?<span class="heading-accent heading-accent-start"/);
    assert.match(growth, /accent\.className = "heading-accent"/);
    assert.equal(index.includes('faqTitle">Häufige Fragen<span class="hero-period"'), false);
    assert.match(read('rovgo-ds.css'), /\.heading-accent-start \{\s*margin-inline: 0 auto;/);
    assert.equal(growth, read('public/rovgo-v6-hypergrowth.js'));
    assert.equal(app, read('public/app.html'));
  });

  it('gives form fields a visible border, boxed checkbox, and a full-width EFZ preference row', () => {
    const css = read('rovgo-ds.css');
    const index = read('index.html');
    assert.match(css, /border: 2px solid #7d8791;/);
    assert.match(css, /background: #fbfbfc;/);
    assert.match(css, /input\[type="checkbox"\] \{[\s\S]*width: 18px; height: 18px;/);
    assert.match(css, /accent-color: #E60000;/);
    assert.match(css, /\.prefer-row \{[\s\S]*grid-column: 1 \/ -1;/);
    assert.match(index, /<\/div>\s*<label class="prefer-row" id="preferEfzRow">/);
    assert.match(index, /rovgo-ds\.css\?v=20270102d/);
    assert.match(read('sw.js'), /rovgo-v31-pwa/);
    assert.match(read('rovgo-homepage.js'), /\[A-Z\]\[A-Za-z0-9\+\]/);
    assert.match(read('rovgo-homepage.js'), /rovgo-brand rovgo-brand-text/);
    assert.match(read('rovgo-ds.css'), /\.rovgo-brand-text \{[\s\S]*color: #E60000 !important;/);
    assert.match(read('rovgo-homepage.js'), /host\.hidden = true/);
    assert.equal(read('rovgo-homepage.js').includes('i < 3'), false);
    assert.match(read('rovgo-ds.css'), /\.footer-social \{ display: none; \}/);
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    assert.match(read('rovgo-ds.css'), /\.rovgo-mark \{[\s\S]*color: #E05A50;/);
    assert.equal(read('index.html').includes('rovgo-mark-suffix">Ai</span><span class="rovgo-square"'), false);
    assert.equal(read('app.html').includes('rovgo-mark-suffix">App</span><span class="rovgo-square"'), false);
    assert.match(read('rovgo-homepage.js'), /data-suffix/);
    assert.equal(read('app.html').includes('app-official-logo" src="/icons/rovgo-logo.svg" alt="ROVGO." width="220"'), false);
    assert.equal(read('index.html').includes('</span> · Koppigenstrasse'), false);
    assert.equal(read('app.html').includes('· Koppigenstrasse'), false);
    assert.match(read('app.html'), /rovgo\.ch · rovgo\.com/);
    assert.equal(css, read('public/rovgo-ds.css'));
    assert.equal(read('sw.js'), read('public/sw.js'));
  });
});
