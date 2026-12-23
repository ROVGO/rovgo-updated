import { authenticatePartnerRequest, partnerSummary } from '../../../_lib/partner-auth.js';
import { partnerReviewStats } from '../../../_lib/reviews.js';
import { privateJson, privateOptions } from '../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestGet(context) {
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);
  const reviews = await partnerReviewStats(context.env, auth.partner.slug);
  return privateJson({
    ok: true,
    partner: partnerSummary(auth.partner),
    reviews
  });
}
