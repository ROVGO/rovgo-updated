import { createWorkCertificate, loadCertificateByCode, renderCertificateHtml } from '../../../_lib/certificates.js';
import { ensureSchemaForEnv } from '../../../_lib/db.js';
import { authenticatePartnerRequest } from '../../../_lib/partner-auth.js';
import { readJsonBody } from '../../../_lib/platform.js';
import { privateHtml, privateJson, privateOptions } from '../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestPost(context) {
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);
  const body = await readJsonBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid JSON' }, 400);
  const result = await createWorkCertificate(context.env, auth.partner, body);
  if (!result.ok) return privateJson({ ok: false, error: result.error }, result.status || 400);
  return privateJson({ ok: true, certificate: result.certificate }, 201);
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const url = new URL(context.request.url);
  const code = url.searchParams.get('code');
  if (code) {
    const loaded = await loadCertificateByCode(context.env, code);
    if (!loaded.ok) return privateJson({ ok: false, error: loaded.error }, loaded.status || 404);
    return privateHtml(renderCertificateHtml(loaded.certificate, loaded.repeat));
  }
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);
  return privateJson({ ok: false, error: 'verification code is required' }, 400);
}
