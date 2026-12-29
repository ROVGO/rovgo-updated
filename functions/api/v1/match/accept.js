import { acceptMatchToken, matchHtmlResponse, previewMatchToken } from '../../../_lib/matching.js';
import { jsonResponse, optionsResponse } from '../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = url.searchParams.get('token') || '';
  if (!token) {
    return jsonResponse({ ok: false, error: 'token is required' }, 400);
  }
  const preview = await previewMatchToken(context.env, token);
  return matchHtmlResponse(preview.html, preview.status);
}

export async function onRequestPost(context) {
  const contentType = String(context.request.headers.get('content-type') || '');
  let token = '';
  let extras = {};
  if (contentType.includes('application/json')) {
    const body = await context.request.json().catch(() => ({}));
    token = String((body && body.token) || '');
    extras = body || {};
  } else {
    const form = await context.request.formData().catch(() => null);
    token = String((form && form.get('token')) || '');
    extras = {
      price_chf: form && form.get('price_chf'),
      estimated_hours: form && form.get('estimated_hours')
    };
  }
  if (!token) {
    return jsonResponse({ ok: false, error: 'token is required' }, 400);
  }
  const accepted = await acceptMatchToken(context.env, token, extras);
  return matchHtmlResponse(accepted.html, accepted.status, accepted.redirect);
}
