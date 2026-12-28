import { ensureSchemaForEnv } from '../../_lib/db.js';
import { privateJson, privateOptions } from '../../_lib/private-response.js';
import { readReferralStats } from '../../_lib/referrals.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const url = new URL(context.request.url);
  const result = await readReferralStats(context.env, url.searchParams.get('code'));
  if (!result.ok) return privateJson({ ok: false, error: result.error }, result.status || 400);
  return privateJson(result);
}
