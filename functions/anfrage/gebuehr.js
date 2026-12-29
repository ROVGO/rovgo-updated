import { ensureSchemaForEnv } from '../_lib/db.js';
import { createCommissionCheckout, loadCommissionPage } from '../_lib/commission.js';
import { confirmationPage, feePage, matchingHtml, statusPage } from '../_lib/matching-pages.js';
import { matchingCopy } from '../_lib/matching-copy.js';
import { findPartnerRecord } from '../_lib/db.js';

async function readToken(context) {
  const url = new URL(context.request.url);
  if (context.request.method === 'POST') {
    const type = String(context.request.headers.get('content-type') || '');
    if (type.includes('application/json')) {
      const body = await context.request.json().catch(() => ({}));
      return String(body.token || url.searchParams.get('token') || '');
    }
    const form = await context.request.formData().catch(() => null);
    return String((form && form.get('token')) || url.searchParams.get('token') || '');
  }
  return String(url.searchParams.get('token') || '');
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const token = await readToken(context);
  const loaded = await loadCommissionPage(context.env, token);
  const copy = matchingCopy(loaded.request && (loaded.request.language || loaded.request.lang));
  if (!loaded.ok) {
    return matchingHtml(statusPage(null, copy.t.feeTitle, loaded.status === 410 ? copy.t.expired : copy.t.invalid), loaded.status || 401);
  }
  if (loaded.deal.status === 'completed') {
    const partner = await findPartnerRecord(context.env, loaded.deal.partner_id);
    return matchingHtml(confirmationPage({
      request: loaded.request,
      partner: partner.row || {},
      deal: loaded.deal,
      showContacts: true
    }));
  }
  const paid = String(new URL(context.request.url).searchParams.get('paid') || '') === '1';
  return matchingHtml(feePage({
    request: loaded.request,
    deal: loaded.deal,
    side: loaded.side,
    token,
    paid
  }));
}

export async function onRequestPost(context) {
  await ensureSchemaForEnv(context.env);
  const token = await readToken(context);
  const loaded = await loadCommissionPage(context.env, token);
  const copy = matchingCopy(loaded.request && (loaded.request.language || loaded.request.lang));
  if (!loaded.ok) {
    return matchingHtml(statusPage(null, copy.t.feeTitle, loaded.status === 410 ? copy.t.expired : copy.t.invalid), loaded.status || 401);
  }
  if (loaded.deal.status !== 'awaiting_commission') {
    return matchingHtml(feePage({ request: loaded.request, deal: loaded.deal, side: loaded.side, token, paid: true }));
  }
  const checkout = await createCommissionCheckout(context.env, loaded.deal, loaded.side, token);
  if (checkout.already) {
    return matchingHtml(feePage({ request: loaded.request, deal: loaded.deal, side: loaded.side, token, paid: true }));
  }
  if (!checkout.ok || !checkout.url) {
    return matchingHtml(statusPage(loaded.request, copy.t.feeTitle, copy.t.invalid), checkout.status || 502);
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: checkout.url,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer'
    }
  });
}
