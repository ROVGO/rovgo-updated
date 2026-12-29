import { registerTreuhaender } from '../../../_lib/treuhaender.js';
import {
  jsonResponse,
  optionsResponse,
  readJsonBody
} from '../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet() {
  return jsonResponse({
    ok: true,
    endpoint: 'https://rovgo.ch/api/v1/treuhaender/register',
    methods: ['GET', 'POST', 'OPTIONS'],
    description: 'Register a Swiss Treuhand or advisory firm and receive a TH- referral code. After 3 referred companies activate, the account receives 90 free days and 0% commission for subscribers, or 5% per job without a subscription.'
  });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }
  const result = await registerTreuhaender(context.env, body);
  if (!result.ok) {
    return jsonResponse({
      ok: false,
      error: result.error,
      fields: result.fields || undefined
    }, result.status || 500);
  }
  return jsonResponse(result.body, result.status || 200);
}
