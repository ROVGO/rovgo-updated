import { ensureSchemaForEnv } from '../_lib/db.js';
import { confirmOptOut, loadOptOutPage } from '../_lib/matching-standard.js';
import { matchingHtml, optOutPage, statusPage } from '../_lib/matching-pages.js';
import { matchingCopy } from '../_lib/matching-copy.js';

async function readToken(context) {
  const url = new URL(context.request.url);
  if (context.request.method === 'POST') {
    const form = await context.request.formData().catch(() => null);
    return String((form && form.get('token')) || url.searchParams.get('token') || '');
  }
  return String(url.searchParams.get('token') || '');
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const token = await readToken(context);
  const loaded = await loadOptOutPage(context.env, token);
  const copy = matchingCopy('de');
  if (!loaded.ok) {
    return matchingHtml(statusPage(null, copy.t.optOut, loaded.status === 410 ? copy.t.expired : copy.t.invalid), loaded.status || 401);
  }
  return matchingHtml(optOutPage(loaded.partner, token, false));
}

export async function onRequestPost(context) {
  await ensureSchemaForEnv(context.env);
  const token = await readToken(context);
  const done = await confirmOptOut(context.env, token);
  const copy = matchingCopy(done.partner && done.partner.language);
  if (!done.ok) {
    return matchingHtml(statusPage(null, copy.t.optOut, copy.t.invalid), done.status || 400);
  }
  return matchingHtml(optOutPage(done.partner, token, true));
}
