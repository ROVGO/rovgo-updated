import { unsubscribeByToken } from '../../../_lib/outreach.js';
import { handleUnsubscribe } from '../../../_lib/unsubscribe-page.js';
import { asTrimmedString, jsonResponse, optionsResponse } from '../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  const accept = String(context.request.headers.get('Accept') || '');
  if (accept.includes('application/json')) {
    const url = new URL(context.request.url);
    const token = asTrimmedString(url.searchParams.get('token'));
    const result = await unsubscribeByToken(context.env, token);
    return jsonResponse(result.ok ? { ok: true, unsubscribed: true } : { ok: false, error: result.error }, result.status || 400);
  }
  return handleUnsubscribe(context);
}

export async function onRequestPost(context) {
  return handleUnsubscribe(context);
}
