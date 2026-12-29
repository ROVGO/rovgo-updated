import { lookupRequestStatus } from '../../_lib/request-status.js';
import { jsonResponse, optionsResponse, readJsonBody } from '../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet() {
  return jsonResponse({
    ok: true,
    endpoint: 'https://rovgo.ch/api/v1/track',
    methods: ['GET', 'POST', 'OPTIONS'],
    description: 'Track a ROVGO request. The tracking number alone is not enough; the matching customer email is required. Responses never include name, email, phone, or description.',
    required_fields: ['tracking_number', 'customer_email']
  }, 200, { 'Cache-Control': 'no-store' });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400, { 'Cache-Control': 'no-store' });
  }
  const result = await lookupRequestStatus(body, context.env || {});
  if (!result.ok) {
    return jsonResponse({ ok: false, error: result.error }, result.status || 400, { 'Cache-Control': 'no-store' });
  }
  return jsonResponse(result, 200, { 'Cache-Control': 'no-store' });
}
