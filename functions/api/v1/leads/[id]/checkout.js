import { authenticatePartnerRequest } from '../../../../_lib/partner-auth.js';
import { ensureSchemaForEnv } from '../../../../_lib/db.js';
import { startLeadUnlockCheckout } from '../../../../_lib/paid-leads.js';
import { jsonResponse, optionsResponse } from '../../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestPost(context) {
  await ensureSchemaForEnv(context.env);
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
  const result = await startLeadUnlockCheckout(context.env, context.params.id, auth.partner);
  return jsonResponse(result, result.status || 200);
}
