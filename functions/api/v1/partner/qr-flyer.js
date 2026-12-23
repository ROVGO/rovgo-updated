import { authenticatePartnerRequest } from '../../../_lib/partner-auth.js';
import { renderQrFlyer } from '../../../_lib/qr-flyer.js';
import { privateHtml, privateJson, privateOptions } from '../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestGet(context) {
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);
  return privateHtml(renderQrFlyer(auth.partner));
}
