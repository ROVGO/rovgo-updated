# ROVGO contributor guide

ROVGO is a Swiss platform for finding services and projects. Its homepage
identity is "Direkt finden. Sofort abschliessen." and "Alle Branchen, Berufe,
Services & Projekte — Schweiz & Weltweit." Write the user-facing brand "Ai"
with an uppercase A and lowercase i.

## Architecture

- Cloudflare Pages serves the root static site and `functions/` APIs. Keep
  corresponding static assets under `public/` byte-identical where mirrored.
- Cloudflare D1 (SQLite), not Prisma, is the application database. Keep
  `schema.sql` and `functions/_lib/schema.js` synchronized and handle existing
  database migrations.
- Brevo sends transactional email; Stripe handles checkout and signed webhooks.
  Never put credentials or customer information in code or public documents.
- `functions/api/v1/` contains the HTTP APIs; `functions/mcp.js` exposes MCP.
  `/api/v1/universal-search` and MCP `universal_search` route Swiss directory
  queries to D1 and travel/global queries to configured server-side search.
- Customer leads require the existing email OTP flow in
  `functions/_lib/paid-leads.js`. Preserve AES-GCM protection, payment
  verification, the three lead-unlock limit and VIP seat/waitlist rules.
- Search queries are free text. Mask obvious email, telephone and card patterns
  before sending to external services; never send dedicated contact fields.
  Masking is best effort, not a guarantee of anonymity.

## Working locally

Run `npm test` and `npx vite build --outDir <temporary-directory>` for relevant
changes. The regular `npm run build` additionally stamps `dist/`; preserve
existing user files and do not deploy without explicit permission.
Keep `llms.txt` and `public/llms.txt` identical. Document new APIs and required
environment variable names, but never their values.
