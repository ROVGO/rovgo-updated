import { registerProvider } from '../../../_lib/providers.js';
import {
  jsonResponse,
  optionsResponse,
  readJsonBody
} from '../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  const result = await registerProvider(context.env, body);
  if (!result.ok) {
    return jsonResponse({
      ok: false,
      error: result.error,
      fields: result.fields || undefined
    }, result.status || 500);
  }
  return jsonResponse(result.body, result.status || 200);
}
