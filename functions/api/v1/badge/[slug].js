import { loadVerifiedPartner, renderBadgeSvg } from '../../../_lib/partner-profile-page.js';
import { safeAll } from '../../../_lib/db.js';
import { isPartnerSuspendedOrBanned } from '../../../_lib/bans.js';

function isActiveCompany(row) {
  const status = String(row?.status || '').trim().toLowerCase();
  const entityType = String(row?.entity_type || '').trim().toLowerCase();
  const companyName = String(row?.company_name || '').trim();
  return status === 'active' && Boolean(companyName) && !isPartnerSuspendedOrBanned(row) &&
    (entityType === 'business' || entityType === 'company');
}

function svgResponse(svg, status = 200) {
  return new Response(svg, {
    status,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'no-store',
      'CDN-Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

function cleanSlug(raw) {
  return String(raw || '')
    .replace(/\.svg$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 64);
}

export async function onRequestGet(context) {
  const slug = cleanSlug(context.params && context.params.slug);
  if (!slug) return svgResponse('', 404);
  try {
    const result = await loadVerifiedPartner(context.env, slug, { strict: true });
    if (!result.ok) return svgResponse('', 503);
    const partner = result.partner;
    if (!isActiveCompany(partner)) return svgResponse('', 404);
    const email = String(partner.email || '').trim();
    for (const table of ['partners', 'providers']) {
      const linked = await safeAll(context.env,
        `SELECT * FROM ${table} WHERE LOWER(slug) = LOWER(?) OR (? != '' AND LOWER(email) = LOWER(?))`,
        [slug, email, email]);
      if (!linked.ok) return svgResponse('', 503);
      if (linked.rows.some((row) => !isActiveCompany(row))) return svgResponse('', 404);
    }
    return svgResponse(renderBadgeSvg(slug));
  } catch {
    console.error('Badge lookup failed');
    return svgResponse('', 503);
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Max-Age': '86400'
    }
  });
}

export async function onRequest(context) {
  if (context.request.method === 'OPTIONS') return onRequestOptions();
  if (context.request.method === 'HEAD') {
    const response = await onRequestGet(context);
    return new Response(null, { status: response.status, headers: response.headers });
  }
  if (context.request.method !== 'GET') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: {
        Allow: 'GET, HEAD, OPTIONS',
        'Content-Type': 'text/plain; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
  return onRequestGet(context);
}
