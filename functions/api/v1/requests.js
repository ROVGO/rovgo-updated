import { ensureSchemaForEnv } from '../../_lib/db.js';
import { submitInstantRequest } from '../../_lib/instant-request.js';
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
    endpoint: 'https://rovgo.ch/api/v1/requests',
    methods: ['GET', 'POST', 'OPTIONS'],
    description: 'Create a ROVGO customer request through the shared intake, spam shield, and dual-routing pipeline.',
    required_fields: ['description', 'customer_name'],
    contact_rule: 'Provide customer_email and/or customer_phone.',
    optional_fields: ['city', 'postal_code', 'sector', 'language', 'recurrence']
  });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }
  await ensureSchemaForEnv(context.env);
  const result = await submitInstantRequest(context.env, body, {
    waitUntil: typeof context.waitUntil === 'function' ? context.waitUntil.bind(context) : undefined,
    request: context.request
  });
  const headers = result.retry_after ? { 'Retry-After': String(result.retry_after) } : {};
  return jsonResponse(result.body, result.status, headers);
}
