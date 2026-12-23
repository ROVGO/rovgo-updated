import { ensureSchemaForEnv } from '../../_lib/db.js';
import { submitQuickRequest } from '../../_lib/quick-request.js';
import {
  jsonResponse,
  optionsResponse,
  readJsonBody
} from '../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet() {
  return jsonResponse({
    ok: true,
    endpoint: 'https://rovgo.ch/api/v1/quick-request',
    methods: ['GET', 'POST', 'OPTIONS'],
    description: 'One-line ROVGO request. Sector and Swiss city are classified automatically.',
    required_fields: ['description'],
    contact_rule: 'Provide customer_email, customer_phone, or contact.',
    optional_fields: ['city', 'postal_code', 'sector', 'language', 'consent']
  });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }
  await ensureSchemaForEnv(context.env);
  const result = await submitQuickRequest(context.env, body, {
    waitUntil: typeof context.waitUntil === 'function' ? context.waitUntil.bind(context) : undefined,
    request: context.request
  });
  const headers = result.retry_after ? { 'Retry-After': String(result.retry_after) } : {};
  return jsonResponse(result.body, result.status, headers);
}
