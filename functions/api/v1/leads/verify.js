import { ensureSchemaForEnv } from '../../../_lib/db.js';
import { verifyLeadOtp } from '../../../_lib/paid-leads.js';
import { jsonResponse, optionsResponse, readJsonBody } from '../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  await ensureSchemaForEnv(context.env);
  const result = await verifyLeadOtp(context.env, body.challenge_id, body.code || body.otp);
  return jsonResponse(result, Number.isInteger(result.status) ? result.status : 200);
}
