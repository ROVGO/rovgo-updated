import { authorizeAdminRequest, adminJson } from '../../../../_lib/admin-auth.js';
import { readJsonBody } from '../../../../_lib/platform.js';
import { reviewStrikeReport } from '../../../../_lib/strikes.js';

export async function onRequestOptions() {
  return adminJson({ ok: true }, 204);
}

export async function onRequestPost(context) {
  const auth = await authorizeAdminRequest(context);
  if (!auth.ok) return auth.response;
  const body = await readJsonBody(context.request);
  if (body === null) return adminJson({ ok: false, error: 'Invalid JSON' }, 400);
  const result = await reviewStrikeReport(context.env, body);
  if (!result.ok) return adminJson({ ok: false, error: result.error }, result.status || 400);
  return adminJson({ ok: true, report: result.report, resulting_strike_level: result.resulting_strike_level });
}
