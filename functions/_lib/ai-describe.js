import { classifyRequestText } from './classify.js';
import { ensureSchemaForEnv, hasDb, safeFirst, safeRun } from './db.js';
import { PROFESSIONS, resolveProfession, suggestProfessionFromText } from './professions.js';
import { LANGUAGES, LANGUAGE_SET, SECTORS, asTrimmedString, sanitizeLang, sanitizeLimited } from './platform.js';

export const AI_DESCRIBE_MAX_CHARS = 2000;
export const AI_DESCRIBE_TIMEOUT_MS = 12000;
export const AI_DESCRIBE_MODEL = '@cf/zai-org/glm-4.7-flash';
// glm-4.7-flash: about 5,500 neurons/M input and 36,400 neurons/M output.
// A catalog prompt is roughly 1,800 input + 280 output tokens, about 20 neurons.
// 400 calls stay near 8,000 neurons, inside the 10,000 free daily allocation.
export const AI_DESCRIBE_DAILY_CAP = 400;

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
  const profession = suggestProfessionFromText(original, suggestion.suggestedSector);
  return {
    text: lines.join('\n'),
    lang: safeLang,
    source: 'fallback',
    suggestedProfession: profession ? profession.title : '',
    suggestedProfessionId: profession ? profession.id : '',
    ...suggestion
  };
}

function extractJsonObject(text) {
  const raw = asTrimmedString(text);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { /* continue */ }
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
  }
  return null;
}

function parseAiPayload(result) {
  if (!result) return null;
  if (typeof result === 'string') return extractJsonObject(result) || { description: result };
  const choice = result.choices && result.choices[0] && result.choices[0].message
    ? result.choices[0].message.content
    : '';
  const text = asTrimmedString(
    choice
    || (typeof result.response === 'string' ? result.response : '')
    || result.result
    || result.text
    || ''
  );
  if (result.response && typeof result.response === 'object' && !text) return result.response;
  if (!text) return null;
  return extractJsonObject(text) || { description: text };
}

function utcDayKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

export async function consumeAiDailyBudget(env, now = Date.now()) {
  // Preview has the AI binding and no D1. Production has D1, so a D1 error fails closed.
  if (!hasDb(env)) return { allowed: true, remaining: AI_DESCRIBE_DAILY_CAP, tracked: false };
  try {
    const schema = await ensureSchemaForEnv(env);
    if (!schema || schema.ok === false) return { allowed: false, remaining: 0 };
    const key = `ai-describe:day:${utcDayKey(now)}`;
    const existing = await safeFirst(env, 'SELECT count, window_start FROM rate_limits WHERE key = ? LIMIT 1', [key]);
    if (!existing.ok) return { allowed: false, remaining: 0 };
    const count = existing.row ? Number(existing.row.count) || 0 : 0;
    if (count >= AI_DESCRIBE_DAILY_CAP) return { allowed: false, remaining: 0 };
    const next = count + 1;
    const write = await safeRun(
      env,
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET count = excluded.count, window_start = excluded.window_start`,
      [key, next, now]
    );
    if (!write.ok) return { allowed: false, remaining: 0 };
    return { allowed: true, remaining: Math.max(0, AI_DESCRIBE_DAILY_CAP - next), tracked: true };
  } catch {
    return { allowed: false, remaining: 0 };
  }
}

async function rewriteWithWorkersAi(env, payload) {
  if (!env || !env.AI || typeof env.AI.run !== 'function') return null;
  const labels = copyFor(payload.lang);
  const sectorCatalog = SECTORS.map((sector) => `${sector.key}: ${sector.name}`).join('; ');
  const professionCatalog = PROFESSIONS.map((job) => `${job.noga} | ${job.title}`).join('; ');
  const prompt = [
    'Structure one customer service request. Return JSON only.',
    'Keep every original detail. Do not invent facts, prices, or professions.',
    `Write description in language code ${payload.lang}.`,
    `sector must be one of these keys: ${sectorCatalog}.`,
    'profession must be copied exactly from this official list, or be an empty string if none fits:',
    professionCatalog,
    `description must use these headings: ${labels.scope}, ${labels.location}, ${labels.timing}.`,
    payload.country ? `Country: ${payload.country}` : '',
    payload.plz ? `Postal code: ${payload.plz}` : '',
    'Notes:',
    payload.text
  ].filter(Boolean).join('\n');

  const result = await Promise.race([
    env.AI.run(AI_DESCRIBE_MODEL, {
      messages: [
        { role: 'system', content: 'You extract structured Swiss service requests. Never invent an EFZ or EBA title. Reply with JSON only.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: 700,
      temperature: 0,
      reasoning_effort: 'none',
      chat_template_kwargs: { enable_thinking: false },
      response_format: {
        type: 'json_schema',
        json_schema: {
          type: 'object',
          properties: {
            sector: { type: 'string' },
            profession: { type: 'string' },
            description: { type: 'string' }
          },
          required: ['sector', 'profession', 'description']
        }
      }
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), AI_DESCRIBE_TIMEOUT_MS))
  ]);
  const parsed = parseAiPayload(result);
  if (!parsed) return null;
  const description = asTrimmedString(parsed.description);
  if (!description || description.length < 8) return null;
  const sector = SECTORS.find((item) => item.key === asTrimmedString(parsed.sector).toUpperCase())
    || SECTORS.find((item) => item.key === asTrimmedString(parsed.sector));
  const profession = resolveProfession(parsed.profession);
  return {
    description: description.slice(0, AI_DESCRIBE_MAX_CHARS + 400),
    sector: sector || null,
    profession
  };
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
  const budget = await consumeAiDailyBudget(env);
  if (budget.allowed) {
    try {
      const ai = await rewriteWithWorkersAi(env, validation.record);
      if (ai) {
        const sector = ai.sector || SECTORS.find((item) => item.key === fallback.suggestedSector);
        const profession = ai.profession || suggestProfessionFromText(validation.record.text, sector ? sector.key : fallback.suggestedSector) || resolveProfession(fallback.suggestedProfession);
        return {
          ok: true,
          text: ai.description,
          original: validation.record.text,
          lang: fallback.lang,
          source: 'workers-ai',
          suggestedSector: sector ? sector.key : fallback.suggestedSector,
          suggestedSectorName: sector ? sector.name : fallback.suggestedSectorName,
          sectorConfidence: ai.sector ? 'high' : fallback.sectorConfidence,
          suggestedProfession: profession ? profession.title : '',
          suggestedProfessionId: profession ? profession.id : ''
        };
      }
    } catch {
      // Deterministic fallback below. Raw prompt text is never stored or logged.
    }
  }
  return {
    ok: true,
    text: fallback.text,
    original: validation.record.text,
    lang: fallback.lang,
    source: 'fallback',
    suggestedSector: fallback.suggestedSector,
    suggestedSectorName: fallback.suggestedSectorName,
    sectorConfidence: fallback.sectorConfidence,
    suggestedProfession: fallback.suggestedProfession,
    suggestedProfessionId: fallback.suggestedProfessionId
  };
}

export { LANGUAGES, COPY as AI_DESCRIBE_COPY };
