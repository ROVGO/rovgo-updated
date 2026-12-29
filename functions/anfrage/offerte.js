import { ensureSchemaForEnv } from '../_lib/db.js';
import {
  evaluateRequestDeadlines,
  loadOfferForm,
  submitOffer
} from '../_lib/matching-standard.js';
import {
  matchingHtml,
  offerFormPage,
  statusPage
} from '../_lib/matching-pages.js';
import { matchingCopy } from '../_lib/matching-copy.js';

async function readToken(context) {
  const url = new URL(context.request.url);
  if (context.request.method === 'POST') {
    const type = String(context.request.headers.get('content-type') || '');
    if (type.includes('application/json')) {
      const body = await context.request.json().catch(() => ({}));
      return { token: String(body.token || url.searchParams.get('token') || ''), body };
    }
    const form = await context.request.formData().catch(() => null);
    const body = {};
    if (form) {
      for (const [key, value] of form.entries()) body[key] = String(value);
    }
    return { token: String(body.token || url.searchParams.get('token') || ''), body };
  }
  return { token: String(url.searchParams.get('token') || ''), body: {} };
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const { token } = await readToken(context);
  const loaded = await loadOfferForm(context.env, token);
  const copy = matchingCopy('de');
  if (!loaded.ok) {
    return matchingHtml(statusPage(null, loaded.status === 410 ? copy.t.expired : copy.t.invalid, loaded.status === 410 ? copy.t.expired : copy.t.invalid), loaded.status || 401);
  }
  await evaluateRequestDeadlines(context.env, loaded.request);
  return matchingHtml(offerFormPage(loaded.request, token));
}

export async function onRequestPost(context) {
  await ensureSchemaForEnv(context.env);
  const { token, body } = await readToken(context);
  const submitted = await submitOffer(context.env, token, body);
  const copy = matchingCopy(submitted.request && submitted.request.language);
  if (!submitted.ok) {
    return matchingHtml(statusPage(submitted.request, copy.t.offerTitle, submitted.reason === 'already' ? copy.t.already : copy.t.invalid), submitted.status || 400);
  }
  return matchingHtml(statusPage(submitted.request, copy.t.offerTitle, copy.t.sendOffer));
}
