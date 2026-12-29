import { ensureSchemaForEnv } from '../_lib/db.js';
import { loadDealPage } from '../_lib/matching-standard.js';
import { confirmationPage, matchingHtml, statusPage } from '../_lib/matching-pages.js';
import { matchingCopy } from '../_lib/matching-copy.js';

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const token = String(new URL(context.request.url).searchParams.get('token') || '');
  const loaded = await loadDealPage(context.env, token);
  const copy = matchingCopy(loaded.request && loaded.request.language);
  if (!loaded.ok) {
    return matchingHtml(statusPage(null, copy.t.confirmTitle, loaded.status === 410 ? copy.t.expired : copy.t.invalid), loaded.status || 401);
  }
  const completed = String(loaded.deal.status) === 'completed';
  return matchingHtml(confirmationPage({
    request: loaded.request,
    partner: loaded.partner,
    deal: loaded.deal,
    showContacts: completed
  }));
}
