# ROVGO matching and deals standard

Permanent matching standard for rovgo.ch. Tunables live only in `functions/_lib/matching-config.js`.

## Modes

- **Offerten** (default, including old clients and API calls with no mode): nominated providers send a Persönliche Offerte; the customer compares and accepts.
- **Sofortauftrag**: the first suitable acceptance wins, atomically.

## Nomination

Up to `NOMINATE_LIMIT` (5) registered partners per round. Ranking: exact profession fit, then verified rating with a neutral prior for newcomers (`RATING_PRIOR` 4.0, weight 3), then approximate distance from Swiss place coordinates. Banned or suspended partners are excluded. A known different profession is excluded; partners without a stored profession stay eligible in their sector and rank lower.

Round 1: active subscribers within `RADIUS_NEAR_KM` (25). If none, or no response after `WIDEN_AFTER_MINUTES` (15), widen to `RADIUS_WIDE_KM` (50) and to registered partners who opted in to receive requests without an active subscription. Unregistered businesses and outreach leads are never contacted. Remote-service requests have no distance cap. At most `MAX_PER_ROUND` (5) per round and `MAX_CONTACTED` (10) in total.

## Timing

The hourly cron is too coarse for 15 minutes. The cron worker uses `*/5 * * * *` for `matching_timers` only; other jobs stay hourly. Deadlines are also evaluated lazily when a matching page is opened. **The cron worker must be redeployed** after this change (`workers/cron`).

## Offerten

Each nominated provider may send one offer within `OFFER_SUBMIT_HOURS` (1): price CHF, fixed or estimate, basis once/weekly/monthly/hourly matching the request, earliest date, short note. The customer sees offers live and may accept anytime. Submitted offers stay acceptable for `OFFER_ACCEPT_HOURS` (24). At most `MAX_OFFERS` (5).

## Subscription gate

A provider without an active subscription may offer or accept. If chosen, they have `SUBSCRIPTION_GATE_HOURS` (1) to activate via the existing Stripe / TWINT / QR-Rechnung flow (prices unchanged). Payment in that window completes the deal automatically. Otherwise the selection lapses and the customer may choose another. Granted free periods and other legitimately activated tiers count as active.

## Deal

After acceptance both sides receive contacts. A deal is stored with the request reference (from 10001), parties, price, basis, date, mode, and status. Payment is directly between the parties, 0% commission. ROVGO only facilitates. `deals.settlement` defaults to `direct` so an optional online payment can be added later.

## No response

After `STILL_SEARCHING_HOURS` (1) the customer is told we are still searching. Search continues up to `SEARCH_CLOSE_HOURS` (24), then the customer is informed and the request is closed. The old 6-hour escalation does not run on new-flow requests.

## Legacy

Requests without `matching_mode` keep the previous first-accept path. Old HMAC tokens without a `purpose` claim remain valid as accept tokens. GET never mutates; confirmation requires POST.

## Security

Signed, expiring, purpose-separated HMAC links (`MATCH_TOKEN_SECRET`). Atomic DB transitions. Output escaped. Contact data stripped from offer notes. Providers cannot see rivals’ offers. Pages send noindex, no-store, no-referrer and are excluded from the service-worker cache.

## Proposed AGB / privacy notes (not applied)

If legal text is updated later, consider stating: two request modes; anonymised description until acceptance; contact release after a completed deal; optional opt-in for registered providers without an active subscription; 0% commission and a contract between customer and provider; ROVGO as facilitator only.

## Infra

1. Pages deploy applies additive D1 migrations via `ensureSchema`.
2. Redeploy `workers/cron` so the 5-minute matching schedule is registered.
3. Keep `MATCH_TOKEN_SECRET` and `CRON_SECRET` unchanged.
