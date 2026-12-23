import {
  CORS_HEADERS,
  buildRepeatRequestUrl,
  repeatRequestCtaLabel,
  sanitizeLang
} from './platform.js';

export const PRIVATE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow'
};

export function privateJson(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...PRIVATE_HEADERS,
      ...extraHeaders
    }
  });
}

export function privateHtml(html, status = 200, extraHeaders = {}) {
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      ...PRIVATE_HEADERS,
      ...extraHeaders
    }
  });
}

export function privateOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      ...PRIVATE_HEADERS
    }
  });
}

export function readCookie(request, name) {
  const header = String(request.headers.get('Cookie') || '');
  const parts = header.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf('=');
    if (eq < 1) continue;
    if (trimmed.slice(0, eq) === name) {
      try {
        return decodeURIComponent(trimmed.slice(eq + 1));
      } catch {
        return null;
      }
    }
  }
  return '';
}

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderRepeatRequestCta({ sector, city, lang } = {}) {
  const safeLang = sanitizeLang(lang);
  const href = buildRepeatRequestUrl({ sector, city, lang: safeLang });
  const label = repeatRequestCtaLabel(safeLang);
  const dir = safeLang === 'ar' ? 'rtl' : 'ltr';
  return `<p class="no-print" dir="${dir}" style="margin:24px 0 0;">
    <a href="${escapeHtml(href)}" style="display:inline-block;background:#D52B1E;color:#fff;text-decoration:none;border-radius:8px;min-height:44px;line-height:44px;padding:0 16px;font-weight:800;">${escapeHtml(label)}</a>
  </p>`;
}
