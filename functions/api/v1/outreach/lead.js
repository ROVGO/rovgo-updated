import { claimedLeadDetails, publicLeadPreview } from '../../../_lib/outreach.js';
import {
  asTrimmedString,
  jsonResponse,
  optionsResponse
} from '../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = asTrimmedString(url.searchParams.get('lead_id') || url.searchParams.get('token'));
  const email = asTrimmedString(url.searchParams.get('email')).toLowerCase();
  if (!token) {
    return jsonResponse({ ok: false, error: 'lead_id is required' }, 400);
  }

  const result = email
    ? await claimedLeadDetails(context.env, { token, email })
    : await publicLeadPreview(context.env, token);

  if (!result.ok) {
    return jsonResponse({ ok: false, error: result.error }, result.status || 400);
  }
  return jsonResponse({
    ok: true,
    preview: result.preview,
    request: result.request || undefined
  });
}
