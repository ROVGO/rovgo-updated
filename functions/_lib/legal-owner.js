import { asTrimmedString } from './platform.js';

export const LEGAL_OWNER_FALLBACK = 'ROVGO, 3427 Utzenstorf, Bern, Schweiz';
export const LEGAL_OWNER_ADDRESS = '3427 Utzenstorf, Bern, Schweiz';

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function configuredLegalOwnerName(env) {
  const raw = env && env.LEGAL_OWNER_NAME != null ? String(env.LEGAL_OWNER_NAME) : '';
  return asTrimmedString(raw).slice(0, 160);
}

export function renderLegalOwnerLine(env) {
  const name = configuredLegalOwnerName(env);
  if (!name) return LEGAL_OWNER_FALLBACK;
  return `Inhaber: ${escapeHtml(name)}, ROVGO, ${LEGAL_OWNER_ADDRESS}`;
}

export function injectLegalOwner(html, env) {
  const source = String(html || '');
  const rendered = renderLegalOwnerLine(env);
  return source.replace(
    /(<span\b[^>]*\bdata-legal-owner\b[^>]*>)([\s\S]*?)(<\/span>)/gi,
    (_match, open, _inner, close) => `${open}${rendered}${close}`
  );
}

export function isLegalOwnerPath(pathname) {
  const path = String(pathname || '').replace(/\/+$/, '') || '/';
  return path === '/impressum'
    || path === '/impressum.html'
    || path === '/agb'
    || path === '/agb.html';
}
