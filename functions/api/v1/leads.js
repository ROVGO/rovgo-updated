import { authenticatePartnerRequest } from '../../_lib/partner-auth.js';
import { ensureSchemaForEnv, safeAll } from '../../_lib/db.js';
import { startLeadOtp } from '../../_lib/paid-leads.js';
import { jsonResponse, optionsResponse, readJsonBody } from '../../_lib/platform.js';

function citySlug(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
  const partner = auth.partner;
  const rows = await safeAll(
    context.env,
    `SELECT l.id, l.tracking_id, l.sector, l.city, l.postal_code, l.public_summary,
      l.budget_range, l.unlock_count, l.verified_at,
      u.status AS unlock_status
     FROM paid_leads l
     LEFT JOIN lead_unlocks u ON u.lead_id = l.id AND u.partner_id = ?
     WHERE l.city_slug = ? AND LOWER(l.country) = LOWER(?)
       AND LOWER(l.sector) = LOWER(?)
     ORDER BY l.verified_at DESC LIMIT 100`,
    [partner.id, citySlug(partner.city), partner.country || 'CH', partner.sector || '']
  );
  if (!rows.ok) return jsonResponse({ ok: false, error: 'Could not load leads' }, 503);
  return jsonResponse({ ok: true, leads: rows.rows });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  const result = await startLeadOtp(context.env, body, { request: context.request });
  const headers = result.retry_after ? { 'Retry-After': String(result.retry_after) } : {};
  return jsonResponse(result, Number.isInteger(result.status) ? result.status : 200, headers);
}
