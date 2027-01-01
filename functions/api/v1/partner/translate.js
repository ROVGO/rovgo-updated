import { authenticatePartnerRequest } from '../../../_lib/partner-auth.js';
import { readJsonBody } from '../../../_lib/platform.js';
import { privateJson, privateOptions } from '../../../_lib/private-response.js';
import { translateText } from '../../../_lib/translate.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestPost(context) {
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);
  const body = await readJsonBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid JSON' }, 400);
  const result = await translateText(context.env, body.text || body.q || '', {
    sourceLang: body.source_lang || body.sourceLang || 'de',
    targetLang: body.target_lang || body.targetLang || 'de'
  });
  return privateJson({ ok: true, ...result });
}
