import { authenticatePartnerRequest, updatePartnerProfile } from '../../../_lib/partner-auth.js';
import { readJsonBody } from '../../../_lib/platform.js';
import { privateJson, privateOptions } from '../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestPatch(context) {
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);

  const body = await readJsonBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid JSON' }, 400);

  if (body.partner_id && Number(body.partner_id) !== Number(auth.partner.id)) {
    return privateJson({ ok: false, error: 'Forbidden' }, 403);
  }

  const result = await updatePartnerProfile(context.env, auth.partner, body);
  if (!result.ok) return privateJson({ ok: false, error: result.error }, result.status || 400);
  return privateJson({ ok: true, partner: result.partner });
}
