import { ensureSchemaForEnv, hasDb } from '../../_lib/db.js';
import {
  acceptMatchToken,
  loadRequestForMatch,
  matchHtmlResponse,
  previewMatchToken,
  runGeoMatch
} from '../../_lib/matching.js';
import { requireMatchTokenSecret } from '../../_lib/match-token.js';
import { startLeadOtp } from '../../_lib/paid-leads.js';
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
    const preview = await previewMatchToken(context.env, url.searchParams.get('token') || '');
    return matchHtmlResponse(preview.html, preview.status);
  }

  return jsonResponse({
    ok: true,
    endpoint: 'https://rovgo.ch/api/v1/match',
    methods: ['GET', 'POST', 'OPTIONS'],
    description: 'Start a new request with email OTP verification, or match an existing verified request.',
    post_fields: {
      existing_request: ['tracking_id', 'request_id'],
      new_request: ['sector', 'postal_code', 'city', 'customer_name', 'customer_email', 'description']
    },
    accept: 'GET /api/v1/match?action=accept&token=<signed-token>',
    token_ttl_hours: 48
  });
}

export async function onRequestPost(context) {
  const url = new URL(context.request.url);
  if (String(url.searchParams.get('action') || '').toLowerCase() === 'accept') {
    const contentType = String(context.request.headers.get('content-type') || '');
    let token = url.searchParams.get('token') || '';
    let extras = {};
    if (contentType.includes('application/json')) {
      const body = await readJsonBody(context.request);
      token = (body && body.token) || token;
      extras = body || {};
    } else {
      const form = await context.request.formData().catch(() => null);
      token = (form && form.get('token')) || token;
      extras = {
        price_chf: form && form.get('price_chf'),
        estimated_hours: form && form.get('estimated_hours'),
        price_basis: form && form.get('price_basis')
      };
    }
    const accepted = await acceptMatchToken(context.env, token, extras);
    return matchHtmlResponse(accepted.html, accepted.status, accepted.redirect);
  }

  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }
  if (!(body.tracking_id || body.trackingId || body.request_id || body.requestId)) {
    const result = await startLeadOtp(context.env, body, { request: context.request });
    return jsonResponse(result, Number.isInteger(result.status) ? result.status : 200);
  }

  const secretCheck = requireMatchTokenSecret(context.env);
  if (!secretCheck.ok) {
    return jsonResponse({ ok: false, error: secretCheck.error }, 503);
  }
  await ensureSchemaForEnv(context.env);
  if (!hasDb(context.env)) {
    return jsonResponse({ ok: false, error: 'D1 is not available' }, 503);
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
