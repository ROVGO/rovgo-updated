import { authenticatePartnerRequest } from '../../../_lib/partner-auth.js';
import { readCookie } from '../../../_lib/private-response.js';
import { PARTNER_SESSION_COOKIE } from '../../../_lib/partner-auth.js';
import { asTrimmedString, isValidEmail, readJsonBody } from '../../../_lib/platform.js';
import { privateJson, privateOptions } from '../../../_lib/private-response.js';
import { submitStrikeReport } from '../../../_lib/strikes.js';
import { safeFirst } from '../../../_lib/db.js';
import { ensureSchemaForEnv } from '../../../_lib/db.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestPost(context) {
  await ensureSchemaForEnv(context.env);
  const body = await readJsonBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid JSON' }, 400);

  const cookie = readCookie(context.request, PARTNER_SESSION_COOKIE);
  const header = asTrimmedString(context.request.headers.get('Authorization'));
  if (cookie || /^Bearer\s+/i.test(header)) {
    const auth = await authenticatePartnerRequest(context.env, context.request);
    if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);
    const result = await submitStrikeReport(context.env, {
      reporterType: 'partner',
      reporter: auth.partner,
      body
    });
    if (!result.ok) return privateJson({ ok: false, error: result.error }, result.status || 400);
    return privateJson({ ok: true, report: result.report }, 201);
  }

  const trackingId = asTrimmedString(body.order_tracking_id || body.tracking_id);
  const email = asTrimmedString(body.customer_email).toLowerCase();
  if (!trackingId || !isValidEmail(email)) {
    return privateJson({ ok: false, error: 'Authentication required' }, 401);
  }
  const request = await safeFirst(
    context.env,
    `SELECT tracking_id, customer_email FROM requests WHERE tracking_id = ? LIMIT 1`,
    [trackingId]
  );
  if (!request.ok || !request.row || asTrimmedString(request.row.customer_email).toLowerCase() !== email) {
    return privateJson({ ok: false, error: 'Authentication required' }, 401);
  }
  const result = await submitStrikeReport(context.env, {
    reporterType: 'customer',
    reporter: { email },
    body: { ...body, target_type: 'partner' }
  });
  if (!result.ok) return privateJson({ ok: false, error: result.error }, result.status || 400);
  return privateJson({ ok: true, report: result.report }, 201);
}
