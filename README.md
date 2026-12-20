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

Public configuration is the `ROVGO_CONFIG` block at the top of the `index.html` script:
- `firebaseDatabaseUrl`
- `web3formsAccessKey`
- `stripePaymentLink`

Leave a value empty to use the safe fallback (localStorage tracking, skipped email, or the Partner-werden modal).
