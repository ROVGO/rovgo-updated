import { affiliateIdentity, affiliateStats, revokeAffiliateKey, rotateAffiliateKey } from '../../../_lib/affiliate.js';
import { privateJson } from '../../../_lib/private-response.js';

export async function onRequestGet({ env, request }) {
  const auth = await affiliateIdentity(env, request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status);
  const result = await affiliateStats(env, auth.partner);
  return privateJson(result, result.status || 200);
}

async function changeKey({ env, request }, revoke) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return privateJson({ ok: false, error: 'Invalid origin' }, 403);
  }
  const auth = await affiliateIdentity(env, request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status);
  if (auth.apiKey) return privateJson({ ok: false, error: 'Partner session required' }, 403);
  const result = revoke ? await revokeAffiliateKey(env, auth.partner.id) : await rotateAffiliateKey(env, auth.partner.id);
  return privateJson(result, result.status || 200);
}

export function onRequestPost(context) {
  return changeKey(context, false);
}

export function onRequestDelete(context) {
  return changeKey(context, true);
}
