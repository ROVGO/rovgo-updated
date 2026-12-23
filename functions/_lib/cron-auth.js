import { constantTimeEqual } from './crypto.js';
import { asTrimmedString, jsonResponse } from './platform.js';
import { ADMIN_FORBIDDEN_QUERY_KEYS, extractBearerToken, queryContainsSecret } from './admin-auth.js';

export const CRON_FORBIDDEN_QUERY_KEYS = ADMIN_FORBIDDEN_QUERY_KEYS.concat([
  'cron_secret',
  'cronsecret'
]);

export const CRON_NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow'
};

export function cronJson(body, status = 200, extraHeaders = {}) {
  return jsonResponse(body, status, {
    ...CRON_NO_STORE_HEADERS,
    ...extraHeaders
  });
}

export function cronSecret(env) {
  const cron = env && env.CRON_SECRET ? String(env.CRON_SECRET).trim() : '';
  if (cron) return cron;
  return env && env.OUTREACH_ADMIN_KEY ? String(env.OUTREACH_ADMIN_KEY).trim() : '';
}

export function queryContainsCronSecret(url) {
  if (queryContainsSecret(url)) return true;
  for (const name of CRON_FORBIDDEN_QUERY_KEYS) {
    if (url.searchParams.has(name)) return true;
  }
  return false;
}

export async function authorizeCronRequest(context) {
  const request = context && context.request;
  const url = new URL(request.url);
  if (queryContainsCronSecret(url)) {
    return {
      ok: false,
      response: cronJson({
        ok: false,
        error: 'Cron secret must be sent in the Authorization header'
      }, 400)
    };
  }

  const secret = cronSecret(context && context.env);
  if (!secret) {
    return {
      ok: false,
      response: cronJson({ ok: false, error: 'Cron endpoint is not configured' }, 503)
    };
  }

  const provided = extractBearerToken(request.headers ? request.headers.get('Authorization') : '');
  const authorized = provided ? await constantTimeEqual(provided, secret) : false;
  if (!authorized) {
    return {
      ok: false,
      response: cronJson({ ok: false, error: 'Unauthorized' }, 401)
    };
  }

  return { ok: true, secret };
}

export { asTrimmedString };
