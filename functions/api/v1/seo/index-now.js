import { constantTimeEqual } from '../../../_lib/crypto.js';
import { submitSitemapUrlsToIndexNow } from '../../../_lib/indexnow.js';
import {
  asTrimmedString,
  jsonResponse,
  optionsResponse,
  readJsonBody
} from '../../../_lib/platform.js';

const FORBIDDEN_QUERY_KEYS = [
  'key',
  'admin_key',
  'adminkey',
  'token',
  'authorization',
  'outreach_admin_key',
  'api_key',
  'apikey'
];

function extractBearerToken(headerValue) {
  const header = asTrimmedString(headerValue);
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function queryContainsSecret(url) {
  for (const name of FORBIDDEN_QUERY_KEYS) {
    if (url.searchParams.has(name)) return true;
  }
  return false;
}

function wantsDryRun(body, url) {
  if (body && (body.dry_run === true || body.dryRun === true || body.dry_run === 'true')) {
    return true;
  }
  const flag = asTrimmedString(url.searchParams.get('dry_run') || url.searchParams.get('dryRun')).toLowerCase();
  return flag === '1' || flag === 'true' || flag === 'yes';
}

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestPost(context) {
  const request = context.request;
  const url = new URL(request.url);

  if (queryContainsSecret(url)) {
    return jsonResponse({
      ok: false,
      error: 'Admin key must be sent in the Authorization header'
    }, 400);
  }

  const adminKey = context && context.env ? String(context.env.OUTREACH_ADMIN_KEY || '').trim() : '';
  if (!adminKey) {
    return jsonResponse({ ok: false, error: 'IndexNow submitter not configured' }, 503);
  }

  const provided = extractBearerToken(request.headers ? request.headers.get('Authorization') : '');
  const authorized = provided ? await constantTimeEqual(provided, adminKey) : false;
  if (!authorized) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  let body = {};
  const contentType = String(request.headers.get('Content-Type') || '').toLowerCase();
  if (contentType.includes('application/json') || contentType.includes('+json')) {
    const parsed = await readJsonBody(request);
    if (parsed === null) {
      return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
    }
    body = parsed;
  }

  const result = await submitSitemapUrlsToIndexNow(context.env, {
    dryRun: wantsDryRun(body, url)
  });

  if (!result.ok && result.error && String(result.error).startsWith('sitemap_unavailable')) {
    return jsonResponse(result, 502);
  }
  if (!result.ok && result.error === 'indexnow_unreachable') {
    return jsonResponse(result, 502);
  }
  return jsonResponse(result, result.ok ? 200 : 502);
}
