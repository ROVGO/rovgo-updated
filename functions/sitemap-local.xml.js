import { localSitemapXml } from './_lib/local-pages.js';
import { maybeNotifyLocalIndexNow } from './_lib/local-indexnow.js';

function schedule(context, promise) {
  if (context && typeof context.waitUntil === 'function') {
    context.waitUntil(promise);
    return;
  }
  promise.catch(() => {});
}

export async function onRequestGet(context) {
  schedule(context, maybeNotifyLocalIndexNow(context.env, context.request).catch(() => ({ ok: false })));
  return new Response(localSitemapXml(), {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400'
    }
  });
}
