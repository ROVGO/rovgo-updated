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
    endpoint: 'https://rovgo.ch/api/v1/quick-request',
    methods: ['GET', 'POST', 'OPTIONS'],
    description: 'One-line ROVGO request. Email OTP verification is required before any business is notified.',
    required_fields: ['description', 'customer_email', 'city', 'sector'],
    contact_rule: 'Provide a valid customer_email or email contact; phone-only requests cannot be OTP verified.',
    optional_fields: ['postal_code', 'language', 'consent']
  });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }
  await ensureSchemaForEnv(context.env);
  const result = await startLeadOtp(context.env, body, { request: context.request, quick: true });
  const headers = result.retry_after ? { 'Retry-After': String(result.retry_after) } : {};
  return jsonResponse(result, Number.isInteger(result.status) ? result.status : 200, headers);
}
