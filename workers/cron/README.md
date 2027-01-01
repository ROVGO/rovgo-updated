# ROVGO Cron Worker

Cloudflare Worker that calls `POST https://rovgo.ch/api/v1/cron/run`. Hourly for the existing jobs; every 5 minutes for `matching_timers` only. Redeploy this worker after the matching-standard release.

## Setup

1. Set the same secret on the Pages project and on this Worker:

```bash
npx wrangler pages secret put CRON_SECRET --project-name rovgo
npx wrangler secret put CRON_SECRET --config workers/cron/wrangler.toml
```

`OUTREACH_ADMIN_KEY` is accepted as a fallback on the Pages endpoint if `CRON_SECRET` is unset. Prefer a dedicated `CRON_SECRET`.

2. Deploy the worker:

```bash
npx wrangler deploy --config workers/cron/wrangler.toml
```

3. Optional dry run (does not send email):

```bash
curl -X POST https://rovgo.ch/api/v1/cron/run \
  -H "Authorization: Bearer $CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"dry_run":true,"tasks":["appointment_reminders","renewal_hook","weekly_digest","leads_nudge","trial_reminder","owner_weekly_digest"]}'
```

The endpoint fails closed with `503` if neither secret is configured, rejects query-string secrets with `400`, and requires `Authorization: Bearer <secret>`.
