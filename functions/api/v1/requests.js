import { ensureSchemaForEnv } from '../../_lib/db.js';
import { startLeadOtp } from '../../_lib/paid-leads.js';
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
    description: 'Start a verified ROVGO lead request. The request is not visible to businesses until its email OTP is verified.',
    required_fields: ['description', 'customer_name', 'customer_email', 'city', 'sector'],
    contact_rule: 'A valid customer_email is required for OTP verification; phone is optional.',
    optional_fields: ['postal_code', 'language', 'recurrence']
  });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }
  await ensureSchemaForEnv(context.env);
  const result = await startLeadOtp(context.env, body, { request: context.request });
  const headers = result.retry_after ? { 'Retry-After': String(result.retry_after) } : {};
  return jsonResponse(result, Number.isInteger(result.status) ? result.status : 200, headers);
}
