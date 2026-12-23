import { authorizeAdminRequest, adminJson } from '../../../_lib/admin-auth.js';
import { privateOptions } from '../../../_lib/private-response.js';
import { listStrikeReports } from '../../../_lib/strikes.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestGet(context) {
  const auth = await authorizeAdminRequest(context);
  if (!auth.ok) return auth.response;
  const url = new URL(context.request.url);
  const status = url.searchParams.get('status') || 'pending';
  const listed = await listStrikeReports(context.env, status === 'all' ? '' : status);
  return adminJson({ ok: true, reports: listed.reports });
}
