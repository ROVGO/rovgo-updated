import { classifyRequestText } from './classify.js';
import { LANGUAGES, LANGUAGE_SET, SECTORS, asTrimmedString, sanitizeLang, sanitizeLimited } from './platform.js';

export const AI_DESCRIBE_MAX_CHARS = 2000;
export const AI_DESCRIBE_TIMEOUT_MS = 2200;
export const AI_DESCRIBE_MODEL = '@cf/meta/llama-3.1-8b-instruct';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 12;
const memoryStore = globalThis.__rovgoAiDescribeRateLimit || (globalThis.__rovgoAiDescribeRateLimit = new Map());

const COPY = {
  de: { scope: 'Umfang', location: 'Ort / PLZ', timing: 'Zeitpunkt / Anforderungen', country: 'Land' },
  en: { scope: 'Scope', location: 'Location / PLZ', timing: 'Timing / Requirements', country: 'Country' },
  fr: { scope: 'Prestations', location: 'Lieu / NPA', timing: 'Délai / exigences', country: 'Pays' },
  it: { scope: 'Ambito', location: 'Luogo / NPA', timing: 'Tempistiche / requisiti', country: 'Paese' },
  es: { scope: 'Alcance', location: 'Lugar / código postal', timing: 'Plazo / requisitos', country: 'País' },
  ar: { scope: 'نطاق العمل', location: 'الموقع / الرمز البريدي', timing: 'التوقيت / المتطلبات', country: 'البلد' },
  pt: { scope: 'Âmbito', location: 'Local / código postal', timing: 'Prazo / requisitos', country: 'País' },
  tr: { scope: 'Kapsam', location: 'Konum / posta kodu', timing: 'Zamanlama / gereksinimler', country: 'Ülke' },
  nl: { scope: 'Omvang', location: 'Locatie / postcode', timing: 'Planning / eisen', country: 'Land' },
  pl: { scope: 'Zakres', location: 'Miejsce / kod pocztowy', timing: 'Termin / wymagania', country: 'Kraj' },
  ru: { scope: 'Объём работ', location: 'Место / индекс', timing: 'Сроки / требования', country: 'Страна' },
  uk: { scope: 'Обсяг робіт', location: 'Місце / індекс', timing: 'Строки / вимоги', country: 'Країна' },
  zh: { scope: '服务范围', location: '地点 / 邮编', timing: '时间 / 要求', country: '国家' },
  ja: { scope: '作業範囲', location: '場所 / 郵便番号', timing: '時期 / 要件', country: '国' },
  ko: { scope: '작업 범위', location: '위치 / 우편번호', timing: '일정 / 요구사항', country: '국가' },
  hi: { scope: 'कार्य क्षेत्र', location: 'स्थान / पिन कोड', timing: 'समय / आवश्यकताएँ', country: 'देश' },
  sv: { scope: 'Omfattning', location: 'Plats / postnummer', timing: 'Tid / krav', country: 'Land' },
  el: { scope: 'Εύρος', location: 'Τοποθεσία / ΤΚ', timing: 'Χρόνος / απαιτήσεις', country: 'Χώρα' },
  sq: { scope: 'Fusha', location: 'Vendndodhja / kodi postar', timing: 'Afati / kërkesat', country: 'Shteti' },
  id: { scope: 'Lingkup', location: 'Lokasi / kode pos', timing: 'Waktu / persyaratan', country: 'Negara' }
};

const TIMING_PATTERN = /\b(heute|morgen|sofort|asap|dringend|woche|wochenende|today|tomorrow|urgent|semaine|demain|oggi|domani|urgente|hoy|mañana|اليوم|غدا|فورا)\b/i;

export function clientIp(request) {
  const cf = request && request.headers ? request.headers.get('CF-Connecting-IP') : '';
  if (cf && cf.trim()) return cf.trim().slice(0, 64);
  const forwarded = request && request.headers ? request.headers.get('X-Forwarded-For') : '';
  if (forwarded) return forwarded.split(',')[0].trim().slice(0, 64);
  return 'unknown';
}

export function enforceAiDescribeRateLimit(request) {
  const ip = clientIp(request);
  const now = Date.now();
  const current = memoryStore.get(ip);
  if (!current || now - current.window_start >= WINDOW_MS) {
    memoryStore.set(ip, { count: 1, window_start: now });
    return { allowed: true, remaining: MAX_REQUESTS - 1, retry_after: 0 };
  }
  current.count += 1;
  memoryStore.set(ip, current);
  if (current.count > MAX_REQUESTS) {
    const retry = Math.max(1, Math.ceil((WINDOW_MS - (now - current.window_start)) / 1000));
    return { allowed: false, remaining: 0, retry_after: retry };
  }
  return { allowed: true, remaining: Math.max(0, MAX_REQUESTS - current.count), retry_after: 0 };
}

export function resetAiDescribeRateLimit() {
  memoryStore.clear();
}

function copyFor(lang) {
  return COPY[lang] || COPY.de;
}

function extractPostal(text, hinted) {
  const hintedPlz = asTrimmedString(hinted).slice(0, 16);
  if (hintedPlz) return hintedPlz;
  const match = String(text || '').match(/\b(\d{4,6})\b/);
  return match ? match[1] : '';
}

function extractTiming(text) {
  const match = String(text || '').match(TIMING_PATTERN);
  return match ? match[1] : '';
}

export function suggestSector(text, currentSector) {
  const classified = classifyRequestText(text, { sector: currentSector });
  const key = classified && classified.sector ? classified.sector : 'ROVGO';
  const sector = SECTORS.find((item) => item.key === key) || SECTORS.find((item) => item.key === 'ROVGO');
  return {
    suggestedSector: sector.key,
    suggestedSectorName: sector.name,
    sectorConfidence: classified.sector_confidence || 'low'
  };
}

export function formatDescribeFallback({ text, lang, country, plz, currentSector } = {}) {
  const safeLang = sanitizeLang(lang);
  const original = asTrimmedString(text).slice(0, AI_DESCRIBE_MAX_CHARS);
  const labels = copyFor(safeLang);
  const postal = extractPostal(original, plz);
  const countryCode = asTrimmedString(country).toUpperCase().slice(0, 8);
  const timing = extractTiming(original);
  const locationParts = [postal, countryCode].filter(Boolean);
  const lines = [
    `${labels.scope}: ${original}`,
    `${labels.location}: ${locationParts.join(' · ') || '—'}`,
    `${labels.timing}: ${timing || '—'}`,
    original
  ];
  const suggestion = suggestSector(original, currentSector);
  return {
    text: lines.join('\n'),
    lang: safeLang,
    source: 'fallback',
    ...suggestion
  };
}

function parseAiText(result) {
  if (!result) return '';
  if (typeof result === 'string') return asTrimmedString(result);
  return asTrimmedString(result.response || result.result || result.text || '');
}

async function rewriteWithWorkersAi(env, payload) {
  if (!env || !env.AI || typeof env.AI.run !== 'function') return null;
  const labels = copyFor(payload.lang);
  const prompt = [
    'Rewrite the customer notes into a clear professional service request.',
    'Keep every original detail. Do not invent facts.',
    `Write in language code ${payload.lang}.`,
    `Use exactly these headings: ${labels.scope}, ${labels.location}, ${labels.timing}.`,
    payload.country ? `Country: ${payload.country}` : '',
    payload.plz ? `Postal code: ${payload.plz}` : '',
    'Notes:',
    payload.text
  ].filter(Boolean).join('\n');

  const result = await Promise.race([
    env.AI.run(AI_DESCRIBE_MODEL, {
      messages: [
        { role: 'system', content: 'You structure service requests. Preserve all user details.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: 400
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), AI_DESCRIBE_TIMEOUT_MS))
  ]);
  const rewritten = parseAiText(result);
  if (!rewritten || rewritten.length < 8) return null;
  return rewritten.slice(0, AI_DESCRIBE_MAX_CHARS + 400);
}

export function validateDescribeInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid JSON' };
  }
  const raw = body.text;
  if (raw == null || typeof raw === 'object') {
    return { ok: false, error: 'text is required' };
  }
  const text = asTrimmedString(raw);
  if (!text) return { ok: false, error: 'text is required' };
  if (String(raw).length > AI_DESCRIBE_MAX_CHARS) {
    return { ok: false, error: `text exceeds ${AI_DESCRIBE_MAX_CHARS} characters` };
  }
  const langRaw = asTrimmedString(body.lang).toLowerCase().slice(0, 8);
  if (langRaw && !LANGUAGE_SET.has(langRaw)) {
    return { ok: false, error: 'unsupported language' };
  }
  return {
    ok: true,
    record: {
      text: text.slice(0, AI_DESCRIBE_MAX_CHARS),
      lang: sanitizeLang(body.lang),
      country: sanitizeLimited(body.country, 8, '').toUpperCase(),
      plz: sanitizeLimited(body.plz || body.postal_code, 16, ''),
      currentSector: sanitizeLimited(body.currentSector || body.sector, 80, '')
    }
  };
}

export async function describeRequest(env, body) {
  const validation = validateDescribeInput(body);
  if (!validation.ok) return validation;
  const fallback = formatDescribeFallback(validation.record);
  try {
    const aiText = await rewriteWithWorkersAi(env, validation.record);
    if (aiText) {
      return {
        ok: true,
        text: aiText,
        original: validation.record.text,
        lang: fallback.lang,
        source: 'workers-ai',
        suggestedSector: fallback.suggestedSector,
        suggestedSectorName: fallback.suggestedSectorName,
        sectorConfidence: fallback.sectorConfidence
      };
    }
  } catch {
    // Deterministic fallback below.
  }
  return {
    ok: true,
    text: fallback.text,
    original: validation.record.text,
    lang: fallback.lang,
    source: 'fallback',
    suggestedSector: fallback.suggestedSector,
    suggestedSectorName: fallback.suggestedSectorName,
    sectorConfidence: fallback.sectorConfidence
  };
}

export { LANGUAGES, COPY as AI_DESCRIBE_COPY };
