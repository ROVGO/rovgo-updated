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

## Verified paid leads (local configuration)

Customer requests submitted through `/api/v1/requests`, `/api/v1/quick-request`,
`/api/v1/ai-request`, or the MCP booking tools require an email OTP before they
are saved as leads or sent to businesses. OTP delivery uses the existing Brevo
integration; phone-only verification is unavailable until an SMS provider is
configured. Set `LEAD_ENCRYPTION_KEY` to 32 random bytes encoded as 64 hex
characters. `LEAD_OTP_SECRET` is recommended; when omitted, the existing
`MATCH_TOKEN_SECRET` is used to hash OTPs. Missing encryption/OTP secrets or
Brevo delivery fails closed.

Verified leads store contact details only as AES-GCM ciphertext. Matching
businesses receive a redacted summary and budget preview. Partner contact
unlock requires `LEAD_UNLOCK_PRICE_CHF` (a positive CHF amount), an authenticated
partner session, and a successful Stripe one-time checkout; D1 atomically
reserves at most three slots per lead. Configure the amount before enabling this flow. The
authenticated partner portal includes the lead list and VIP 499 monthly
checkout. VIP seats are reserved with an atomic conditional insert and limited to three per
normalized city and sector; additional partners are placed on a waitlist.
Do not enable a VIP checkout for a partner with an existing active subscription
until that subscription is changed, to avoid double billing. Stripe webhooks
must include `checkout.session.completed`, `checkout.session.expired`,
`invoice.paid`, and `customer.subscription.deleted` for unlocks, reservation
release, VIP activation, and waitlist promotion.

## Universal search

POST `/api/v1/universal-search` with `{ "query": "...", "lang": "de" }` or
use MCP `universal_search`. Swiss service queries search the D1 partner
directory; travel and global queries search the live web using `SERPAPI_KEY`
or `TAVILY_API_KEY` on the server. Travel prefers SerpApi, other global
searches prefer Tavily, and the other provider is tried if configured and the
first fails. These are sourced web results, not guaranteed flight availability,
prices, or bookings. Classification is heuristic; `country`, `city`, `sector`
or `officialCode` can provide additional context. Search traffic shares the
existing D1-backed daily Ai budget and rate limit and fails closed if D1 usage
tracking or the configured providers are unavailable. Live web searches are
limited to 10 requests per IP in any 60-second window, atomically in D1 and
shared by REST and MCP. They require Cloudflare's `CF-Connecting-IP` header;
this is an application-level limit, not a configured Cloudflare WAF rule.
The search function passes only D1 and the two search-key bindings to its
helpers. This is logical separation within the same Pages deployment, not a
separate Worker or independently isolated Cloudflare secret vault.

Only the free-text query is sent to search providers, with common contact and
card patterns masked. Dedicated customer contact fields are not forwarded.
Masking is best effort, so users should not include sensitive information.
Do not expose provider keys in client code. Lead submissions and OTP remain
separate from this read-only search endpoint.

## Affiliate dashboard

Registered partners can sign in through `/partner/portal` and visit
`/dashboard/affiliate` to obtain their referral link and see counts of referred
company registrations and new OTP-verified customer requests. Requests count
only when submitted with the referral code and subsequently verified; this
does not represent unique customers or retroactively attribute older requests.
The dashboard creates, rotates and revokes an optional read-only API key.
It is shown once and only its hash is stored. Send it as
`Authorization: Bearer <key>` to GET `/api/v1/partner/affiliate` to read only
that partner's referral statistics; it cannot change the key or access leads.

## Customer and partner dashboards

`/dashboard/client` tracks an individual request using its tracking number and
matching email via `/api/v1/track`. `/dashboard/partner` uses the existing
partner portal and sign-in; it shows matching verified leads and the VIP seat
count including reservations. The CHF 149 plan is displayed as unavailable:
it has no checkout in the current system. Lead contact unlocks still require
the separately configured one-time checkout described above.
