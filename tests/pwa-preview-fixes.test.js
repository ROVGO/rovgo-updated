import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('PWA preview fixes', () => {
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

  it('keeps 0% together, hides header Anmeldung in standalone, and uses the ROVGO App mark', () => {
    const css = read('rovgo-ds.css');
    const index = read('index.html');
    assert.equal(css, read('public/rovgo-ds.css'));
    assert.match(css, /\.tri-tagline-zero \{ white-space: nowrap; \}/);
    assert.match(index, /class="tri-tagline-red tri-tagline-zero"/);
    assert.match(css, /#headerSignupCta \{ display: none !important; \}/);
    assert.match(css, /\.rovgo-mark \{/);
    assert.match(css, /\.rovgo-mark-suffix \{ color: #1c1f23;/);
    assert.match(index, /id="headerSignupCta"/);
    assert.match(index, /id="rovgoIosSheetTitle"><span class="rovgo-mark" data-suffix="App"/);
    assert.match(index, /class="logo rovgo-brand header-logo"[^>]*>ROVGO<span class="rovgo-square"><\/span>/);
    assert.match(read('app.html'), /<h1><span class="rovgo-mark" data-suffix="App"/);
    assert.match(read('offline.html'), /class="rovgo-mark" data-suffix="App"/);
    assert.equal(read('app.html'), read('public/app.html'));
    assert.equal(read('offline.html'), read('public/offline.html'));
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    assert.equal(read('rovgo-app-page.js'), read('public/rovgo-app-page.js'));
  });
});
