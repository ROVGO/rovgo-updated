import { loadCertificateByCode, renderCertificateHtml } from '../../_lib/certificates.js';
import { ensureSchemaForEnv } from '../../_lib/db.js';
import { privateHtml, privateJson, privateOptions } from '../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const url = new URL(context.request.url);
  const loaded = await loadCertificateByCode(context.env, url.searchParams.get('code'));
  if (!loaded.ok) return privateJson({ ok: false, error: loaded.error }, loaded.status || 404);
  const accept = String(context.request.headers.get('Accept') || '');
  if (accept.includes('application/json')) {
    return privateJson({
      ok: true,
      certificate: {
        verification_code: loaded.certificate.verification_code,
        order_tracking_id: loaded.certificate.order_tracking_id,
        company_name: loaded.certificate.company_name,
        customer_name: loaded.certificate.customer_name,
        service_description: loaded.certificate.service_description,
        completion_date: loaded.certificate.completion_date,
        warranty_months: loaded.certificate.warranty_months
      },
      repeat_request_url: loaded.repeat_request_url
    });
  }
  return privateHtml(renderCertificateHtml(loaded.certificate, loaded.repeat));
}
