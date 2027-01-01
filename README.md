# ROVGO Launch-Ready Web Application

Complete consolidated feature set:

1. Brand: Swiss red (#D52B1E) logo/favicon, new headline, contrast fix, Swiss SEO meta tags, PWA manifest.
2. All 20 industries grid (clickable to pre-fill search).
3. Canton filter (26 Kantone) + Unified 3-Step AI Request Wizard modal, localStorage persistence.
4. Interactive sample auctions with verified UID badge and side-by-side offer comparison.
5. Consolidated Business Hub modal: advantages, live 468/500 counter, CHF savings calculator (MWST toggle), registration, Firmen-Dashboard with QR/TWINT preview.
6. Unified Teilen & Kontakt modal (Copy Link, WhatsApp, QR, email), 4 key stats, FAQ accordion, Impressum & Datenschutz (nDSG) modals.

14-language support intact (DE default, Swiss spelling). Clean UI, no duplicates.

## Run
```bash
npm install
npm run dev
```

PWA ready: manifest.json + icons in public/.

## Cloudflare Pages
The live site is the static root `index.html`. `_redirects`, `llms.txt`, `sitemap.xml`, `impressum.html`, `datenschutz.html`, and `agb.html` live next to `index.html` and are also copied into `public/` so a Vite `dist/` build keeps them.

For the Git-connected Pages project, select `main` as the production branch,
set the build command to `npm run build`, and set the output directory to
`dist`. Keep Pages Functions enabled: the `functions/` directory provides the
API. The build runs `npm test` first and only stamps the service worker after a
successful Vite build. Vercel builds explicitly skip the Chrome-based browser
test because its build image does not include Chrome; GitHub Actions requires
Chrome and runs that test. GitHub Actions also runs the same build for pull
requests and pushes to `main`; it does not itself deploy or gate an independent
hosting integration. Apply the same build command to any other production
hosting integration, or disable that integration's production deployments.

Node.js 26 is pinned for local, GitHub Actions, and Vercel build consistency.
The search performance test uses a 50 ms median CPU budget to tolerate shared
build-machine variance while catching severe regressions.

ROVGO Ai uses the Pages `AI` binding and the existing D1-backed daily budget.
The description endpoint also has an in-memory per-IP limit; without D1, daily
usage is not tracked across instances. Browser requests omit dedicated contact
fields and mask common email, telephone, and card patterns before sending.
Masking is best-effort and does not reliably identify names or all personal data.

The service worker checks for updates every 30 seconds in visible, online tabs
and on return to a tab. It reloads clean pages after an update; a page with
edited form fields is not reloaded automatically, to avoid losing work. Static
assets use network-first revalidation with an offline fallback. Browser and
downstream CDN caches are instructed to revalidate; the Pages Functions edge
cache uses a deployment-specific key and is bypassed if the deployment identity
is unavailable. A deployment cannot guarantee a sub-second global update:
tests, building, provider deployment, browser checks, and propagation all take
time. Existing tabs running older code and offline visitors may update later.

Public configuration is the `ROVGO_CONFIG` block at the top of the `index.html` script:
- `firebaseDatabaseUrl`
- `web3formsAccessKey`
- `stripePaymentLink`

Leave a value empty to use the safe fallback (localStorage tracking, skipped email, or the Partner-werden modal).
