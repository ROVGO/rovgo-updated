import { ensureSchemaForEnv } from '../_lib/db.js';
import {
  acceptCustomerOffer,
  evaluateRequestDeadlines,
  listCustomerOffers
} from '../_lib/matching-standard.js';
import {
  confirmationPage,
  matchingHtml,
  offersListPage,
  statusPage
} from '../_lib/matching-pages.js';
import { matchingCopy } from '../_lib/matching-copy.js';

async function readPost(context) {
  const url = new URL(context.request.url);
  const type = String(context.request.headers.get('content-type') || '');
  if (type.includes('application/json')) {
    const body = await context.request.json().catch(() => ({}));
    return { token: String(body.token || url.searchParams.get('token') || ''), offerId: body.offer_id };
  }
  const form = await context.request.formData().catch(() => null);
  return {
    token: String((form && form.get('token')) || url.searchParams.get('token') || ''),
    offerId: form ? form.get('offer_id') : url.searchParams.get('offer_id')
  };
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const token = String(new URL(context.request.url).searchParams.get('token') || '');
  const loaded = await listCustomerOffers(context.env, token);
  const copy = matchingCopy(loaded.request && (loaded.request.language || loaded.request.lang));
  if (!loaded.ok) {
    return matchingHtml(statusPage(null, copy.t.yourOffers, loaded.status === 410 ? copy.t.expired : copy.t.invalid), loaded.status || 401);
  }
  await evaluateRequestDeadlines(context.env, loaded.request);
  const fresh = await listCustomerOffers(context.env, token);
  return matchingHtml(offersListPage(fresh.request || loaded.request, fresh.offers || loaded.offers, token));
}

export async function onRequestPost(context) {
  await ensureSchemaForEnv(context.env);
  const { token, offerId } = await readPost(context);
  const accepted = await acceptCustomerOffer(context.env, token, offerId);
  const copy = matchingCopy(accepted.request && (accepted.request.language || accepted.request.lang));
  if (!accepted.ok) {
    return matchingHtml(statusPage(accepted.request, copy.t.yourOffers, accepted.reason === 'already' ? copy.t.already : copy.t.invalid), accepted.status || 400);
  }
  if (accepted.gated) {
    return matchingHtml(statusPage(accepted.request, copy.t.yourOffers, copy.t.gate));
  }
  if (accepted.commission) {
    const { mintMatchToken, TOKEN_PURPOSES, matchingPageUrl, requireMatchTokenSecret } = await import('../_lib/match-token.js');
    const secret = requireMatchTokenSecret(context.env);
    if (secret.ok && accepted.deal) {
      const payToken = await mintMatchToken(secret.secret, {
        purpose: TOKEN_PURPOSES.COMMISSION,
        request_id: Number(accepted.request.id),
        partner_id: Number(accepted.partner.id),
        deal_id: Number(accepted.deal.id),
        match_id: 1,
        exp: Math.floor(Date.now() / 1000) + 48 * 3600
      });
      return new Response(null, {
        status: 303,
        headers: {
          Location: matchingPageUrl('/anfrage/gebuehr', payToken),
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer'
        }
      });
    }
    return matchingHtml(statusPage(accepted.request, copy.t.feeTitle, copy.t.feeWait));
  }
  return matchingHtml(confirmationPage({
    request: accepted.request,
    partner: accepted.partner,
    deal: accepted.deal || { reference: accepted.request.tracking_id },
    showContacts: Boolean(accepted.completed)
  }));
}
