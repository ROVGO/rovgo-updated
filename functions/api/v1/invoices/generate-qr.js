import { authenticatePartnerRequest } from '../../../_lib/partner-auth.js';
import { readJsonBody } from '../../../_lib/platform.js';
import { privateHtml, privateJson, privateOptions } from '../../../_lib/private-response.js';
import { renderQrBillDocument, validateQrBillInput } from '../../../_lib/swiss-qr-bill.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestPost(context) {
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);

  const body = await readJsonBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid JSON' }, 400);

  const validated = validateQrBillInput(auth.partner, body);
  if (!validated.ok) return privateJson({ ok: false, error: validated.error }, validated.status || 400);

  const document = renderQrBillDocument(validated);
  const accept = String(context.request.headers.get('Accept') || '');
  if (accept.includes('application/json') || body.format === 'json') {
    return privateJson({
      ok: true,
      iban: validated.iban,
      mode: validated.mode,
      bills: document.bills
    });
  }
  return privateHtml(document.html);
}
