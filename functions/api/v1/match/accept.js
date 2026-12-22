import { acceptMatchToken, matchHtmlResponse } from '../../../_lib/matching.js';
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
  const accepted = await acceptMatchToken(context.env, token);
  return matchHtmlResponse(accepted.html, accepted.status);
}
