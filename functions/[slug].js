import { maybeNotifyLocalIndexNow } from './_lib/local-indexnow.js';
import {
  looksLikeLocalLandingSlug,
  parseLocalLandingSlug,
  renderLocalLandingPage,
  renderLocalNotFound
} from './_lib/local-pages.js';

function schedule(context, promise) {
  if (context && typeof context.waitUntil === 'function') {
    context.waitUntil(promise);
    return;
  }
  promise.catch(() => {});
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const slug = String(context.params && context.params.slug ? context.params.slug : url.pathname.replace(/^\//, ''));
  const match = parseLocalLandingSlug(slug);
  if (match) {
    schedule(context, maybeNotifyLocalIndexNow(context.env, context.request).catch(() => ({ ok: false })));
    return new Response(renderLocalLandingPage(match), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400'
      }
    });
  }

  if (looksLikeLocalLandingSlug(slug)) {
    return new Response(renderLocalNotFound(slug), {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    });
  }

  return context.next();
}
