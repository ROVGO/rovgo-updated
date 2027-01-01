const STATIC_PAGE_PATHS = new Set([
  '/partner-werden',
  '/partner-werden.html',
  '/impressum',
  '/impressum.html',
  '/datenschutz',
  '/datenschutz.html',
  '/agb',
  '/agb.html'
]);

export const STATIC_CACHE_CONTROL =
  'no-cache, max-age=0, must-revalidate';
const EDGE_STORAGE_CACHE_CONTROL =
  'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400';
export const NO_STORE_CACHE_CONTROL = 'no-store';
export const EDGE_CACHE_FRESH_SECONDS = 3600;
export const EDGE_CACHE_STALE_SECONDS = 86400;
const CACHED_AT_HEADER = 'x-rovgo-cached-at';

function normalizePath(pathname) {
  const path = String(pathname || '/');
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1) || '/';
  return path || '/';
}

export function isSitemapPath(pathname) {
  return /^\/sitemap[^/]*\.xml$/i.test(normalizePath(pathname));
}

export function isLocalLandingPath(pathname) {
  const path = normalizePath(pathname).toLowerCase();
  return /^\/[a-z0-9]+(?:-[a-z0-9]+)+$/.test(path)
    && !STATIC_PAGE_PATHS.has(path)
    && path !== '/partner-werden';
}

export function isStaticCachePath(pathname) {
  const path = normalizePath(pathname);
  return STATIC_PAGE_PATHS.has(path) || isSitemapPath(path) || isLocalLandingPath(path);
}

export function isHomepagePath(pathname) {
  const path = normalizePath(pathname).toLowerCase();
  return path === '/' || path === '/index.html' || path === '/sw.js';
}

export function isUncacheablePath(pathname) {
  const path = normalizePath(pathname).toLowerCase();
  return path === '/mcp'
    || path === '/'
    || path === '/index.html'
    || path === '/sw.js'
    || path.startsWith('/api/')
    || path.startsWith('/api')
    || path.startsWith('/admin')
    || path === '/dashboard'
    || path.startsWith('/dashboard/')
    || path.startsWith('/partner/portal')
    || path.includes('/webhook');
}

export function hasPersonalQuery(url) {
  return url.searchParams.has('track')
    || url.searchParams.has('ref')
    || url.searchParams.has('lead_id')
    || url.searchParams.has('partner');
}

export function deploymentCacheId(env) {
  const sha = env && (env.CF_PAGES_COMMIT_SHA || env.CF_PAGES_DEPLOYMENT_ID);
  const value = sha == null ? '' : String(sha).trim();
  return value || 'local';
}

export function isEdgeCacheableRequest(request) {
  if (!request) return false;
  const method = String(request.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return false;
  if (request.headers && request.headers.get('Authorization')) return false;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }

  if (isUncacheablePath(url.pathname)) return false;
  if (!isStaticCachePath(url.pathname)) return false;
  // ?ref= and ?track= responses set cookies, so they are personalized.
  if (hasPersonalQuery(url)) return false;
  return true;
}

export function cacheKeyFor(request, env) {
  const url = new URL(request.url);
  url.hash = '';
  // Workers Cache API is not purged on a new Pages deploy, so the deployment
  // identity must be part of the key.
  const keyUrl = new URL('https://rovgo.ch/__rovgo_edge_cache');
  keyUrl.searchParams.set('deploy', deploymentCacheId(env));
  keyUrl.searchParams.set('url', url.toString());
  return new Request(keyUrl.toString(), { method: 'GET' });
}

function edgeCache() {
  try {
    return typeof caches !== 'undefined' && caches && caches.default ? caches.default : null;
  } catch {
    return null;
  }
}

function stripInternalHeaders(headers) {
  const next = new Headers(headers);
  next.delete(CACHED_AT_HEADER);
  return next;
}

function cachedAtMs(response) {
  const raw = response && response.headers ? response.headers.get(CACHED_AT_HEADER) : '';
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export async function matchEdgeCache(request, env) {
  const cache = edgeCache();
  if (!cache || deploymentCacheId(env) === 'local' || !isEdgeCacheableRequest(request)) return null;

  try {
    const hit = await cache.match(cacheKeyFor(request, env));
    if (!hit) return null;

    const storedAt = cachedAtMs(hit);
    const ageSeconds = storedAt ? (Date.now() - storedAt) / 1000 : 0;
    if (storedAt && ageSeconds > EDGE_CACHE_FRESH_SECONDS + EDGE_CACHE_STALE_SECONDS) {
      return null;
    }

    const headers = stripInternalHeaders(hit.headers);
    headers.set('Cache-Control', STATIC_CACHE_CONTROL);
    headers.set('CDN-Cache-Control', 'no-store');
    const body = request.method === 'HEAD' ? null : hit.body;
    return {
      response: new Response(body, {
        status: hit.status,
        statusText: hit.statusText,
        headers
      }),
      revalidate: Boolean(storedAt && ageSeconds > EDGE_CACHE_FRESH_SECONDS)
    };
  } catch {
    return null;
  }
}

export function shouldStoreEdgeCache(request, response) {
  if (!isEdgeCacheableRequest(request) || !response) return false;
  if (String(request.method || 'GET').toUpperCase() !== 'GET') return false;
  if (response.status !== 200) return false;
  if (response.headers.get('Set-Cookie')) return false;
  const cacheControl = String(response.headers.get('Cache-Control') || '').toLowerCase();
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) return false;
  return true;
}

export async function putEdgeCache(request, response, env) {
  const cache = edgeCache();
  if (!cache || deploymentCacheId(env) === 'local' || !shouldStoreEdgeCache(request, response)) return false;

  try {
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', EDGE_STORAGE_CACHE_CONTROL);
    headers.delete('CDN-Cache-Control');
    headers.set(CACHED_AT_HEADER, String(Date.now()));
    const stored = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
    await cache.put(cacheKeyFor(request, env), stored);
    return true;
  } catch {
    return false;
  }
}

export const FOUNDER_READ_CACHE_CONTROL =
  'public, max-age=60, stale-while-revalidate=300';

function isFounderReadPath(pathname) {
  const path = normalizePath(pathname).toLowerCase();
  return path === '/api/v1/founder-spots' || path === '/api/v1/pricing';
}

export const BADGE_CACHE_CONTROL =
  'no-store';

function isBadgePath(pathname) {
  const path = normalizePath(pathname).toLowerCase();
  return path.startsWith('/api/v1/badge/') && path.endsWith('.svg');
}

export function applyEdgeCacheHeaders(request, headers) {
  let url;
  try {
    url = new URL(request.url);
  } catch {
    headers.set('Cache-Control', NO_STORE_CACHE_CONTROL);
    return headers;
  }

  if (isEdgeCacheableRequest(request)) {
    headers.set('Cache-Control', STATIC_CACHE_CONTROL);
    headers.set('CDN-Cache-Control', 'no-store');
    return headers;
  }

  if (hasPersonalQuery(url)) {
    headers.set('Cache-Control', NO_STORE_CACHE_CONTROL);
    return headers;
  }

  const method = String(request.method || 'GET').toUpperCase();
  if (isHomepagePath(url.pathname) && (method === 'GET' || method === 'HEAD')) {
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    headers.set('CDN-Cache-Control', 'no-store');
    return headers;
  }

  if (method !== 'GET') {
    headers.set('Cache-Control', NO_STORE_CACHE_CONTROL);
    return headers;
  }

  if (
    String(request.method || 'GET').toUpperCase() === 'GET'
    && isFounderReadPath(url.pathname)
    && !hasPersonalQuery(url)
  ) {
    headers.set('Cache-Control', FOUNDER_READ_CACHE_CONTROL);
    return headers;
  }

  if (
    ['GET', 'HEAD'].includes(String(request.method || 'GET').toUpperCase())
    && isBadgePath(url.pathname)
    && !hasPersonalQuery(url)
  ) {
    headers.set('Cache-Control', BADGE_CACHE_CONTROL);
    headers.set('CDN-Cache-Control', 'no-store');
    return headers;
  }

  if (
    isUncacheablePath(url.pathname)
    || hasPersonalQuery(url)
    || String(request.method || 'GET').toUpperCase() !== 'GET'
  ) {
    headers.set('Cache-Control', NO_STORE_CACHE_CONTROL);
  }
  return headers;
}
