import { authorizeAdminRequest, adminJson } from '../../../_lib/admin-auth.js';
import { ensureSchemaForEnv, safeFirst, safeRun } from '../../../_lib/db.js';
import { asTrimmedString, optionsResponse, readJsonBody } from '../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestPost(context) {
  const auth = await authorizeAdminRequest(context);
  if (!auth.ok) return auth.response;
  await ensureSchemaForEnv(context.env);
  const body = await readJsonBody(context.request);
  if (!body) return adminJson({ ok: false, error: 'Invalid JSON' }, 400);
  const email = asTrimmedString(body.email).toLowerCase();
  const partnerId = Number(body.partner_id || 0);
  const rate = Number(body.rate_percent);
  if (!Number.isFinite(rate) || rate <= 0 || rate > 20) {
    return adminJson({ ok: false, error: 'rate_percent must be between 0 and 20' }, 400);
  }
  const partner = partnerId
    ? await safeFirst(context.env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [partnerId])
    : await safeFirst(context.env, `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`, [email]);
  if (!partner.ok || !partner.row) return adminJson({ ok: false, error: 'partner not found' }, 404);
  await safeRun(context.env, `UPDATE partners SET commission_rate_percent = ?, updated_at = datetime('now') WHERE id = ?`, [rate, partner.row.id]);
  if (partner.row.email) {
    await safeRun(context.env, `UPDATE providers SET commission_rate_percent = ? WHERE LOWER(email) = LOWER(?)`, [rate, partner.row.email]);
  }
  return adminJson({ ok: true, partner_id: partner.row.id, rate_percent: rate });
}
