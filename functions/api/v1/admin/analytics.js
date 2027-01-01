import { authorizeAdminRequest, adminJson } from '../../../_lib/admin-auth.js';
import { collectAdminAnalytics } from '../../../_lib/admin-data.js';
import { optionsResponse } from '../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  const auth = await authorizeAdminRequest(context);
  if (!auth.ok) return auth.response;
  const analytics = await collectAdminAnalytics(context.env);
  if (!analytics.ok) {
    return adminJson({ ok: false, error: analytics.error }, analytics.status || 500);
  }
  return adminJson(analytics);
}

export async function onRequestPost(context) {
  return onRequestGet(context);
}
