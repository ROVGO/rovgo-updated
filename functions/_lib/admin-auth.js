import { constantTimeEqual } from './crypto.js';
import { asTrimmedString, jsonResponse } from './platform.js';

export const ADMIN_FORBIDDEN_QUERY_KEYS = [
  'key',
  'admin_key',
  'adminkey',
  'token',
  'authorization',
  'outreach_admin_key',
  'api_key',
  'apikey',
  'secret'
];

export const ADMIN_NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow'
};

export function extractBearerToken(headerValue) {
  const header = asTrimmedString(headerValue);
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export function queryContainsSecret(url) {
  for (const name of ADMIN_FORBIDDEN_QUERY_KEYS) {
    if (url.searchParams.has(name)) return true;
  }
  return false;
}

export function adminJson(body, status = 200, extraHeaders = {}) {
  return jsonResponse(body, status, {
    ...ADMIN_NO_STORE_HEADERS,
    ...extraHeaders
  });
}

export async function authorizeAdminRequest(context) {
  const request = context && context.request;
  const url = new URL(request.url);
  if (queryContainsSecret(url)) {
    return {
      ok: false,
      response: adminJson({
        ok: false,
        error: 'Admin key must be sent in the Authorization header'
      }, 400)
    };
  }

  const adminKey = context && context.env ? String(context.env.OUTREACH_ADMIN_KEY || '').trim() : '';
  if (!adminKey) {
    return {
      ok: false,
      response: adminJson({ ok: false, error: 'Admin endpoint is not configured' }, 503)
    };
  }

  const headerKey = request.headers ? asTrimmedString(request.headers.get('X-Admin-Key')) : '';
  const provided = extractBearerToken(request.headers ? request.headers.get('Authorization') : '') || headerKey;
  const authorized = provided ? await constantTimeEqual(provided, adminKey) : false;
  if (!authorized) {
    return {
      ok: false,
      response: adminJson({ ok: false, error: 'Unauthorized' }, 401)
    };
  }

  return { ok: true, adminKey };
}
