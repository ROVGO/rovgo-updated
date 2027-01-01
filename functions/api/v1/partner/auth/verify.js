import { partnerSessionCookie, verifyPartnerMagicLink } from '../../../../_lib/partner-auth.js';
import { readJsonBody } from '../../../../_lib/platform.js';
import { privateJson, privateOptions } from '../../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestGet() {
  return privateJson({ ok: false, error: 'Use POST to exchange a sign-in token' }, 405);
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid JSON' }, 400);
  const result = await verifyPartnerMagicLink(context.env, body.token);
  if (!result.ok) {
    return privateJson({ ok: false, error: result.error }, result.status || 401);
  }
  return privateJson(
    { ok: true, partner: result.partner },
    200,
    { 'Set-Cookie': partnerSessionCookie(result.session) }
  );
}
