import { clearPartnerSessionCookie } from '../../../../_lib/partner-auth.js';
import { privateJson, privateOptions } from '../../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestPost() {
  return privateJson(
    { ok: true },
    200,
    { 'Set-Cookie': clearPartnerSessionCookie() }
  );
}
