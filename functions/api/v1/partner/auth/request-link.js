import { requestPartnerMagicLink } from '../../../../_lib/partner-auth.js';
import { readJsonBody } from '../../../../_lib/platform.js';
import { privateJson, privateOptions } from '../../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid JSON' }, 400);
  const result = await requestPartnerMagicLink(context.env, body.email);
  return privateJson({ ok: true, message: result.message }, 200);
}
