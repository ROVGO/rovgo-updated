import { universalSearch } from '../../_lib/universal-search.js';
import { jsonResponse, optionsResponse, readJsonBody } from '../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse({ ok: false, error: 'Invalid JSON object' }, 400, { 'Cache-Control': 'no-store' });
  }
  const result = await universalSearch(context.env || {}, body, context.request);
  const headers = { 'Cache-Control': 'no-store' };
  if (result.retry_after) headers['Retry-After'] = String(result.retry_after);
  return jsonResponse(result, Number.isInteger(result.status) ? result.status : 200, headers);
}
