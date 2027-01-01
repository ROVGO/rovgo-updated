import { classifyRequestText } from './classify.js';
import { clientIp, consumeAiDailyBudget } from './ai-describe.js';
import { ensureSchemaForEnv, hasDb, searchActivePartners } from './db.js';
import { consumeLiveSearchLimit } from './live-search-limit.js';
import { resolveProfession } from './professions.js';
import { asTrimmedString, sanitizeLang } from './platform.js';
import { maskAiText } from '../../public/rovgo-ai-privacy.js';

const TRAVEL = /\b(flights?|flug(?:e|en|ticket)?|airline|hotel|flüge|fliegen|vols?|hôtel|vuelos?|voli)\b|طيران|رحلات|تذاكر|تذكرة|فندق/iu;
const SWISS = /\b(schweiz|switzerland|suisse|svizzera|efz|eba|noga)\b|سويسرا/iu;
const GLOBAL = /\b(worldwide|international|global|weltweit|internationally)\b|عالمي|العالم/iu;
const LOCATION_HINT = /\b(?:in|near|at|en|à|a|bei)\s+[\p{L}][\p{L}-]+|(?:في|بمدينة)\s+[\p{L}]+/iu;

export function classifyUniversalIntent(input, classified) {
  const query = asTrimmedString(input.query);
  const country = asTrimmedString(input.country).toUpperCase();
  if (TRAVEL.test(query)) return 'GLOBAL_TRAVEL_LIVE';
  if ((country && country !== 'CH') || GLOBAL.test(query)) return 'UNIVERSAL_WEB_LIVE';
  if (country === 'CH' || input.city || input.citySlug || input.officialCode ||
      SWISS.test(query) || classified.city_confidence === 'high') return 'SWISS_LOCAL_SERVICE';
  if (LOCATION_HINT.test(query)) return 'UNIVERSAL_WEB_LIVE';
  if (classified.sector_confidence !== 'low') return 'SWISS_LOCAL_SERVICE';
  return 'UNIVERSAL_WEB_LIVE';
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { ...options, redirect: 'manual', signal: controller.signal });
    if (!response.ok) throw new Error('Search provider request failed');
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function searchTavily(key, query) {
  const data = await fetchJson('https://api.tavily.com/search', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, search_depth: 'basic', max_results: 5 })
  });
  if (!Array.isArray(data.results)) throw new Error('Invalid search provider response');
  return data.results.map((item) => ({
    title: String(item.title || '').slice(0, 200),
    url: safeUrl(item.url),
    snippet: String(item.content || '').slice(0, 500)
  })).filter((item) => item.url);
}

async function searchSerp(key, query, lang) {
  const url = new URL('https://serpapi.com/search.json');
  url.search = new URLSearchParams({ engine: 'google', q: query, hl: lang, api_key: key }).toString();
  const data = await fetchJson(url.toString());
  if (!Array.isArray(data.organic_results)) throw new Error('Invalid search provider response');
  return data.organic_results.slice(0, 5).map((item) => ({
    title: String(item.title || '').slice(0, 200),
    url: safeUrl(item.link),
    snippet: String(item.snippet || '').slice(0, 500)
  })).filter((item) => item.url);
}

export async function universalSearch({ DB, SERPAPI_KEY, TAVILY_API_KEY } = {}, input = {}, request) {
  const env = { DB, SERPAPI_KEY, TAVILY_API_KEY };
  const query = asTrimmedString(input.query);
  if (!query || query.length > 2000) return { ok: false, status: 400, error: 'query must contain 1 to 2000 characters' };
  const safeQuery = maskAiText(query);
  const city = asTrimmedString(input.city || input.citySlug).slice(0, 80);
  const profession = resolveProfession(input.officialCode || input.profession);
  const officialSector = /^[A-V]$/i.test(asTrimmedString(input.officialCode))
    ? asTrimmedString(input.officialCode).toUpperCase() : '';
  const classified = classifyRequestText(safeQuery, { city, sector: input.sector || (profession && profession.noga) || officialSector });
  const mode = classifyUniversalIntent(input, classified);
  const language = sanitizeLang(input.lang || input.userLang);
  if (mode === 'SWISS_LOCAL_SERVICE') {
    if (!hasDb(env)) return { ok: false, status: 503, error: 'Local directory is unavailable' };
    await ensureSchemaForEnv(env);
    const sector = classified.sector === 'ROVGO' ? '' : classified.sector;
    const localCity = classified.city === 'Switzerland' ? '' : classified.city || city;
    const result = await searchActivePartners(env, {
      sector, sector_key: sector, city: localCity,
      country: 'CH', limit: 10
    });
    if (!result.db_ready) return { ok: false, status: 503, error: 'Local directory is unavailable' };
    return {
      ok: true, mode, language, sector, city: localCity,
      providers: result.partners.map((p) => ({
        name: p.company_name, city: p.city, postal_code: p.postal_code,
        sector: p.sector, slug: p.slug
      }))
    };
  }

  const serp = asTrimmedString(env && env.SERPAPI_KEY);
  const tavily = asTrimmedString(env && env.TAVILY_API_KEY);
  if (!serp && !tavily) return { ok: false, status: 503, error: 'Live search is not configured' };
  if (!hasDb(env)) return { ok: false, status: 503, error: 'Live search usage tracking is unavailable' };
  const limited = await consumeLiveSearchLimit(env, request);
  if (!limited.allowed) return { ok: false, ...limited };
  const budget = await consumeAiDailyBudget(env, Date.now(), clientIp(request));
  if (!budget.allowed) return { ok: false, status: 429, error: 'Live search usage limit reached' };

  const choices = mode === 'GLOBAL_TRAVEL_LIVE'
    ? [['serpapi', serp, searchSerp], ['tavily', tavily, searchTavily]]
    : [['tavily', tavily, searchTavily], ['serpapi', serp, searchSerp]];
  for (const [source, key, search] of choices) {
    if (!key) continue;
    try {
      const results = await search(key, safeQuery, language);
      return { ok: true, mode, language, source, results, notice: 'Web results are not confirmed bookings or prices.' };
    } catch (error) {
      console.error(`Universal search provider ${source} failed`, error && error.name);
    }
  }
  return { ok: false, status: 502, error: 'Live search providers are unavailable' };
}
