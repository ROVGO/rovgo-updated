import { classifyRequestText } from './classify.js';
import { sha256Hex } from './crypto.js';
import { ensureSchemaForEnv, hasDb, safeFirst, safeRun } from './db.js';
import { PROFESSIONS, resolveProfession, suggestProfessionFromText } from './professions.js';
import { LANGUAGES, LANGUAGE_SET, SECTORS, asTrimmedString, sanitizeLang, sanitizeLimited } from './platform.js';

export const AI_DESCRIBE_MAX_CHARS = 2000;
export const AI_DESCRIBE_TIMEOUT_MS = 12000;
export const AI_DESCRIBE_MODEL = '@cf/google/gemma-4-26b-a4b-it';
export const AI_DESCRIBE_FALLBACK_MODEL = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
// gemma-4-26b: about 9,091 neurons/M input and 27,273 neurons/M output.
// A catalog prompt is roughly 2,200 input + 180 output tokens, about 25 neurons.
// 280 calls stay near 7,000 neurons, inside the 10,000 free daily allocation.
export const AI_DESCRIBE_DAILY_CAP = 280;
export const AI_DESCRIBE_IP_DAILY_CAP = 20;

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 12;
const memoryStore = globalThis.__rovgoAiDescribeRateLimit || (globalThis.__rovgoAiDescribeRateLimit = new Map());

const LANGUAGE_NAMES = {
  de: 'German', en: 'English', fr: 'French', it: 'Italian', es: 'Spanish', ar: 'Arabic',
  pt: 'Portuguese', tr: 'Turkish', nl: 'Dutch', pl: 'Polish', ru: 'Russian', uk: 'Ukrainian',
  zh: 'Chinese', ja: 'Japanese', ko: 'Korean', hi: 'Hindi', sv: 'Swedish', el: 'Greek',
  sq: 'Albanian', id: 'Indonesian'
};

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
  const lines = [`${labels.scope}: ${original}`];
  if (locationParts.length) lines.push(`${labels.location}: ${locationParts.join(' · ')}`);
  if (timing) lines.push(`${labels.timing}: ${timing}`);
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
  if (choice && typeof choice === 'object') return choice;
  if (result.response && typeof result.response === 'object') return result.response;
  const text = asTrimmedString(
    choice
    || (typeof result.response === 'string' ? result.response : '')
    || result.result
    || result.text
    || ''
  );
  if (!text) return null;
  const parsed = extractJsonObject(text);
  if (parsed) return parsed;
  if (text.includes('{')) {
    const pick = (key) => {
      const match = text.match(new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`));
      return match ? match[1] : '';
    };
    const scope = pick('scope');
    if (scope) {
      return {
        sector: pick('sector'),
        profession: pick('profession'),
        scope,
        location: pick('location'),
        timing: pick('timing')
      };
    }
    return null;
  }
  return { description: text };
}

function utcDayKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

async function incrementCappedCounter(env, key, cap, now) {
  const inserted = await safeRun(
    env,
    `INSERT OR IGNORE INTO rate_limits (key, count, window_start) VALUES (?, 0, ?)`,
    [key, now]
  );
  if (!inserted.ok) return { ok: false, allowed: false };
  const updated = await safeRun(
    env,
    `UPDATE rate_limits SET count = count + 1, window_start = ? WHERE key = ? AND count < ?`,
    [now, key, cap]
  );
  if (!updated.ok) return { ok: false, allowed: false };
  const changes = updated.result && updated.result.meta ? Number(updated.result.meta.changes) : NaN;
  if (Number.isFinite(changes)) return { ok: true, allowed: changes > 0 };
  const row = await safeFirst(env, 'SELECT count FROM rate_limits WHERE key = ? LIMIT 1', [key]);
  if (!row.ok || !row.row) return { ok: false, allowed: false };
  return { ok: true, allowed: Number(row.row.count) <= cap };
}

async function deleteStaleAiCounters(env, now) {
  if (Math.random() > 0.05) return;
  const cutoff = now - 2 * 24 * 60 * 60 * 1000;
  await safeRun(
    env,
    `DELETE FROM rate_limits WHERE key LIKE 'ai-describe:%' AND window_start < ?`,
    [cutoff]
  );
}

export async function consumeAiDailyBudget(env, now = Date.now(), ip = '') {
  // Preview has the AI binding and no D1. Production has D1, so a counter error fails closed.
  if (!hasDb(env)) return { allowed: true, remaining: AI_DESCRIBE_DAILY_CAP, tracked: false };
  try {
    // Schema ensure is best-effort. A cached or partial result must not disable AI by itself.
    await ensureSchemaForEnv(env);
    await deleteStaleAiCounters(env, now);
    const day = utcDayKey(now);
    if (ip) {
      const ipHash = await sha256Hex(ip);
      const perIp = await incrementCappedCounter(env, `ai-describe:ip:${day}:${ipHash}`, AI_DESCRIBE_IP_DAILY_CAP, now);
      if (!perIp.ok) return { allowed: false, remaining: 0 };
      if (!perIp.allowed) return { allowed: false, remaining: 0, ip_limited: true };
    }
    const global = await incrementCappedCounter(env, `ai-describe:day:${day}`, AI_DESCRIBE_DAILY_CAP, now);
    if (!global.ok) return { allowed: false, remaining: 0 };
    if (!global.allowed) return { allowed: false, remaining: 0 };
    return { allowed: true, remaining: AI_DESCRIBE_DAILY_CAP, tracked: true };
  } catch {
    return { allowed: false, remaining: 0 };
  }
}

function occursInText(value, text) {
  const needle = asTrimmedString(value).toLowerCase();
  if (!needle) return false;
  return String(text || '').toLowerCase().includes(needle);
}

function timingSupported(timing, text) {
  const value = asTrimmedString(timing);
  if (!value) return false;
  if (occursInText(value, text)) return true;
  const words = value.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 3);
  return words.length > 0 && words.every((word) => occursInText(word, text));
}

function assembleDescription(parsed, payload) {
  const labels = copyFor(payload.lang);
  const scope = asTrimmedString(payload.text);
  let location = asTrimmedString(parsed.location);
  if (location && !occursInText(location, payload.text)) location = '';
  const hints = [payload.plz, payload.country].map((part) => asTrimmedString(part)).filter(Boolean);
  for (const hint of hints) {
    if (!location) location = hint;
    else if (!occursInText(hint, location)) location = `${location}, ${hint}`;
  }
  const timing = timingSupported(parsed.timing, payload.text) ? asTrimmedString(parsed.timing) : '';
  const lines = [];
  if (scope) lines.push(`${labels.scope}: ${scope}`);
  if (location) lines.push(`${labels.location}: ${location}`);
  if (timing) lines.push(`${labels.timing}: ${timing}`);
  return lines.join('\n');
}

function resolveAiProfession(raw, text, sectorKey) {
  const local = suggestProfessionFromText(text, '');
  if (local) return local;
  const direct = resolveProfession(raw);
  if (direct && direct.id === 'individuelle-projekte') {
    return suggestProfessionFromText(text, sectorKey) || direct;
  }
  if (direct && (!sectorKey || sectorKey === 'ROVGO' || direct.noga === sectorKey || direct.id === 'individuelle-projekte')) return direct;
  return suggestProfessionFromText(text, sectorKey) || null;
}

async function rewriteWithWorkersAi(env, payload) {
  if (!env || !env.AI || typeof env.AI.run !== 'function') return null;
  const languageName = LANGUAGE_NAMES[payload.lang] || 'German';
  const sectorCatalog = SECTORS.map((sector) => `${sector.key}: ${sector.name}`).join('; ');
  const professionCatalog = PROFESSIONS.map((job) => `${job.id} = ${job.noga} ${job.title}`).join('; ');
  const professionIds = PROFESSIONS.map((job) => job.id).concat(['']);
  const prompt = [
    'Structure one customer service request. Return JSON only.',
    'Keep every original detail. Do not invent facts, prices, or profession ids.',
    `Write location and timing in ${languageName}.`,
    'location must be only a city, town, area, or postal code copied from the notes.',
    'timing must be copied from the notes. Use an empty string when location or timing was not stated.',
    'Do not invent places, dates, phone numbers, prices, or requirements.',
    `sector must be one of these keys: ${sectorCatalog}.`,
    'profession must be the catalog id of the trade that would normally do this job.',
    'Examples: painting a room -> maler-efz; a leaking tap -> sanitaerinstallateur-efz; a broken socket -> elektroinstallateur-efz.',
    'Leave profession empty only when no listed trade fits.',
    `Catalog: ${professionCatalog}`,
    payload.country ? `Country: ${payload.country}` : '',
    payload.plz ? `Postal code: ${payload.plz}` : '',
    'Notes:',
    payload.text
  ].filter(Boolean).join('\n');

  const requestBody = {
    messages: [
      { role: 'system', content: `You extract structured Swiss service requests. Write customer-facing fields in ${languageName}. Reply with JSON only.` },
      { role: 'user', content: prompt }
    ],
    max_tokens: 500,
    temperature: 0,
    response_format: {
      type: 'json_schema',
      json_schema: {
        type: 'object',
        properties: {
          sector: { type: 'string' },
          profession: { type: 'string', enum: professionIds },
          location: { type: 'string' },
          timing: { type: 'string' }
        },
        required: ['sector', 'profession', 'location', 'timing']
      }
    }
  };

  let result = null;
  const deadline = Date.now() + AI_DESCRIBE_TIMEOUT_MS;
  for (const model of [AI_DESCRIBE_MODEL, AI_DESCRIBE_FALLBACK_MODEL]) {
    const remaining = deadline - Date.now();
    if (remaining < 400) break;
    try {
      result = await Promise.race([
        env.AI.run(model, requestBody),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), remaining))
      ]);
      if (parseAiPayload(result)) break;
    } catch {
      result = null;
    }
  }
  const parsed = parseAiPayload(result);
  if (!parsed) return null;
  const description = assembleDescription(parsed, payload);
  if (!description || description.length < 8) return null;
  const sector = SECTORS.find((item) => item.key === asTrimmedString(parsed.sector).toUpperCase())
    || SECTORS.find((item) => item.key === asTrimmedString(parsed.sector));
  const profession = resolveAiProfession(parsed.profession, payload.text, sector ? sector.key : '');
  const professionSector = profession ? SECTORS.find((item) => item.key === profession.noga) : null;
  return {
    description: description.slice(0, AI_DESCRIBE_MAX_CHARS + 400),
    sector: professionSector || sector || null,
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

export async function describeRequest(env, body, request) {
  const validation = validateDescribeInput(body);
  if (!validation.ok) return validation;
  const fallback = formatDescribeFallback(validation.record);
  const budget = await consumeAiDailyBudget(env, Date.now(), request ? clientIp(request) : '');
  if (budget.allowed) {
    try {
      const ai = await rewriteWithWorkersAi(env, validation.record);
      if (ai) {
        const sector = ai.sector || SECTORS.find((item) => item.key === fallback.suggestedSector);
        const profession = ai.profession || suggestProfessionFromText(validation.record.text, sector ? sector.key : fallback.suggestedSector);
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
