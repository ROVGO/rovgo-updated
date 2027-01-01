import { ensureSchemaForEnv } from '../_lib/db.js';
import {
  loadVerifiedPartner,
  renderPartnerNotFound,
  renderPartnerProfilePage
} from '../_lib/partner-profile-page.js';

function htmlResponse(html, status = 200) {
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': status === 200
        ? 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400'
        : 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

export async function onRequestGet(context) {
  const slug = String(context.params && context.params.slug ? context.params.slug : '');
  try {
    await ensureSchemaForEnv(context.env);
    const loaded = await loadVerifiedPartner(context.env, slug);
    if (!loaded.partner) {
      return htmlResponse(renderPartnerNotFound(slug), 404);
    }
    const html = await renderPartnerProfilePage(context.env, loaded.partner);
    return htmlResponse(html, 200);
  } catch {
    return htmlResponse(renderPartnerNotFound(slug), 404);
  }
}

export async function onRequest(context) {
  if (context.request.method === 'HEAD') {
    const response = await onRequestGet(context);
    return new Response(null, { status: response.status, headers: response.headers });
  }
  if (context.request.method !== 'GET') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
  return onRequestGet(context);
}
