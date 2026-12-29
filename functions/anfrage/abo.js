import { ensureSchemaForEnv } from '../_lib/db.js';
import { completePendingDealsForPartner, loadGatePage } from '../_lib/matching-standard.js';
import { confirmationPage, gatePage, matchingHtml, statusPage } from '../_lib/matching-pages.js';
import { matchingCopy } from '../_lib/matching-copy.js';
import { findPartnerRecord, safeFirst } from '../_lib/db.js';

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const token = String(new URL(context.request.url).searchParams.get('token') || '');
  const loaded = await loadGatePage(context.env, token);
  const copy = matchingCopy('de');
  if (!loaded.ok) {
    return matchingHtml(statusPage(null, copy.t.pay, loaded.status === 410 ? copy.t.expired : copy.t.invalid), loaded.status || 401);
  }
  const partner = await findPartnerRecord(context.env, loaded.partner.id);
  if (partner.row) await completePendingDealsForPartner(context.env, partner.row);
  const deal = await safeFirst(context.env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [loaded.deal.id]);
  if (deal.row && deal.row.status === 'completed') {
    const request = await safeFirst(context.env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [deal.row.request_id]);
    return matchingHtml(confirmationPage({
      request: request.row,
      partner: partner.row || loaded.partner,
      deal: deal.row,
      showContacts: true
    }));
  }
  const request = await safeFirst(context.env, `SELECT language, lang FROM requests WHERE id = ? LIMIT 1`, [loaded.deal.request_id]);
  return matchingHtml(gatePage(loaded.partner, loaded.stripe_url, request.row && (request.row.language || request.row.lang)));
}
