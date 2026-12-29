import { enforceRateLimit } from './_lib/rate-limit.js';
import {
  applyEdgeCacheHeaders,
  isEdgeCacheableRequest,
  matchEdgeCache,
  putEdgeCache,
  shouldStoreEdgeCache
} from './_lib/edge-cache.js';
import { injectLegalOwner, isLegalOwnerPath } from './_lib/legal-owner.js';

const DISCOVERY_LINK =
  '<https://rovgo.ch/.well-known/ai-plugin.json>; rel="ai-plugin", <https://rovgo.ch/.well-known/mcp.json>; rel="mcp", <https://rovgo.ch/llms.txt>; rel="llms-txt", <https://rovgo.ch/openapi.json>; rel="service-desc", <https://rovgo.ch/mcp>; rel="mcp"';

// Permissive enough for AdSense, Stripe checkout links, Web3Forms, QR images,
// IndexNow, inline scripts/styles, and the existing ROVGO frontend.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self' https: data: blob:",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:",
  "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  "connect-src 'self' https:",
  "frame-src 'self' https:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://api.web3forms.com https://buy.stripe.com https://checkout.stripe.com",
  "frame-ancestors 'self'",
  'upgrade-insecure-requests'
].join('; ');

const PERMISSIONS_POLICY = [
  'accelerometer=()',
  'camera=()',
  'geolocation=()',
  'gyroscope=()',
  'magnetometer=()',
  'microphone=(self)',
  'payment=(self)',
  'usb=()'
].join(', ');

function sanitizeCookieValue(value) {
  if (value == null) return '';
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

async function maybeInjectLegalOwner(context, response) {
  let url;
  try {
    url = new URL(context.request.url);
  } catch {
    return response;
  }
  if (!isLegalOwnerPath(url.pathname) || !response || response.status !== 200) return response;
  const contentType = String(response.headers.get('Content-Type') || '');
  if (contentType && !contentType.includes('text/html') && !contentType.includes('text/plain')) {
    return response;
  }
  const html = await response.text();
  const injected = injectLegalOwner(html, context.env || {});
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(injected, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function decorateResponse(context, response) {
  const newHeaders = new Headers(response.headers);

  newHeaders.append('Link', DISCOVERY_LINK);
  newHeaders.set('X-Content-Type-Options', 'nosniff');
  newHeaders.set('X-Frame-Options', 'SAMEORIGIN');
  const path = new URL(context.request.url).pathname || '';
  const privateMatchPage = path.indexOf('/anfrage/') === 0 || path.indexOf('/api/v1/match') === 0;
  newHeaders.set('Referrer-Policy', privateMatchPage ? 'no-referrer' : 'strict-origin-when-cross-origin');
  newHeaders.set('Permissions-Policy', PERMISSIONS_POLICY);
  newHeaders.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  newHeaders.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  applyEdgeCacheHeaders(context.request, newHeaders);

  const url = new URL(context.request.url);
  const track = sanitizeCookieValue(url.searchParams.get('track'));
  const ref = sanitizeCookieValue(url.searchParams.get('ref'));

  if (track) {
    newHeaders.append(
      'Set-Cookie',
      `rovgo_track=${track}; Path=/; Max-Age=7776000; Secure; SameSite=Lax`
    );
  }

  if (ref) {
    newHeaders.append(
      'Set-Cookie',
      `rovgo_ref=${ref}; Path=/; Max-Age=7776000; Secure; SameSite=Lax`
    );
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders
  });
}

async function buildDecoratedResponse(context) {
  const response = await context.next();
  const withOwner = await maybeInjectLegalOwner(context, response);
  return decorateResponse(context, withOwner);
}

function schedule(context, promise) {
  if (context && typeof context.waitUntil === 'function') {
    context.waitUntil(promise);
    return;
  }
  promise.catch(() => {});
}

export async function onRequest(context) {
  const limited = await enforceRateLimit(context);
  if (limited) return limited;

  if (isEdgeCacheableRequest(context.request)) {
    const cached = await matchEdgeCache(context.request, context.env);
    if (cached && cached.response) {
      if (cached.revalidate) {
        schedule(context, buildDecoratedResponse(context).then((fresh) => {
          if (shouldStoreEdgeCache(context.request, fresh)) {
            return putEdgeCache(context.request, fresh.clone(), context.env);
          }
          return false;
        }).catch(() => false));
      }
      return cached.response;
    }
  }

  const finalResponse = await buildDecoratedResponse(context);
  if (shouldStoreEdgeCache(context.request, finalResponse)) {
    schedule(context, putEdgeCache(context.request, finalResponse.clone(), context.env));
  }
  return finalResponse;
}
