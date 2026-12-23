import { ensureSchemaForEnv, hasDb } from '../../_lib/db.js';
import {
  acceptMatchToken,
  loadRequestForMatch,
  matchHtmlResponse,
  runGeoMatch
} from '../../_lib/matching.js';
import { requireMatchTokenSecret } from '../../_lib/match-token.js';
import {
  jsonResponse,
  optionsResponse,
  readJsonBody
} from '../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const action = String(url.searchParams.get('action') || '').toLowerCase();
  if (action === 'accept') {
    const accepted = await acceptMatchToken(context.env, url.searchParams.get('token') || '');
    return matchHtmlResponse(accepted.html, accepted.status);
  }

  return jsonResponse({
    ok: true,
    endpoint: 'https://rovgo.ch/api/v1/match',
    methods: ['GET', 'POST', 'OPTIONS'],
    description: 'Match a ROVGO request to the 5 nearest active partners in the same sector and issue signed one-click accept links.',
    post_fields: {
      existing_request: ['tracking_id', 'request_id'],
      new_request: ['sector', 'postal_code', 'city', 'customer_name', 'customer_email', 'description']
    },
    accept: 'GET /api/v1/match?action=accept&token=<signed-token>',
    token_ttl_hours: 48
  });
}

export async function onRequestPost(context) {
  const secretCheck = requireMatchTokenSecret(context.env);
  if (!secretCheck.ok) {
    return jsonResponse({ ok: false, error: secretCheck.error }, 503);
  }

  await ensureSchemaForEnv(context.env);
  if (!hasDb(context.env)) {
    return jsonResponse({ ok: false, error: 'D1 is not available' }, 503);
  }

  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  const loaded = await loadRequestForMatch(context.env, body);
  if (!loaded.ok) {
    return jsonResponse(
      { ok: false, error: loaded.error, errors: loaded.errors },
      loaded.status || 400
    );
  }

  const matched = await runGeoMatch(context.env, loaded.request, {
    notify: true,
    waitUntil: typeof context.waitUntil === 'function' ? context.waitUntil.bind(context) : undefined
  });
  if (!matched.ok) {
    return jsonResponse({ ok: false, error: matched.error }, matched.status || 500);
  }

  return jsonResponse({
    ok: true,
    tracking_id: matched.tracking_id,
    request_id: matched.request_id,
    created: Boolean(loaded.created),
    matched: matched.matched,
    already_accepted: Boolean(matched.already_accepted),
    partners: matched.partners
  });
}
