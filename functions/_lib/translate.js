import { asTrimmedString, sanitizeLang } from './platform.js';

const TRANSLATE_TIMEOUT_MS = 4000;
const PARTNER_SOURCE_LANGS = new Set(['ar', 'en', 'fr', 'it']);

function fallbackResult(originalText, sourceLang) {
  return {
    translated: false,
    originalText,
    translatedText: null,
    sourceLang: sourceLang || 'de'
  };
}

function deeplEndpoint(apiKey) {
  return String(apiKey || '').trim().endsWith(':fx')
    ? 'https://api-free.deepl.com/v2/translate'
    : 'https://api.deepl.com/v2/translate';
}

async function fetchWithTimeout(url, options, timeoutMs = TRANSLATE_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function translateWithDeepL(env, text, sourceLang, targetLang) {
  const apiKey = env && env.DEEPL_API_KEY ? String(env.DEEPL_API_KEY).trim() : '';
  if (!apiKey) return null;
  const body = new URLSearchParams();
  body.set('text', text);
  body.set('target_lang', String(targetLang || 'DE').toUpperCase());
  if (sourceLang && sourceLang !== 'de') body.set('source_lang', String(sourceLang).toUpperCase());
  const response = await fetchWithTimeout(deeplEndpoint(apiKey), {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${apiKey}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body
  });
  if (!response.ok) return null;
  const data = await response.json().catch(() => null);
  const translated = data && Array.isArray(data.translations) && data.translations[0]
    ? asTrimmedString(data.translations[0].text)
    : '';
  return translated || null;
}

async function translateWithWorkersAi(env, text, sourceLang, targetLang) {
  if (!env || !env.AI || typeof env.AI.run !== 'function') return null;
  const result = await Promise.race([
    env.AI.run('@cf/meta/m2m100-1.2b', {
      text,
      source_lang: sourceLang || 'en',
      target_lang: targetLang || 'de'
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), TRANSLATE_TIMEOUT_MS))
  ]);
  const translated = result && (result.translated_text || result.translation || result.text);
  return asTrimmedString(translated) || null;
}

export function shouldTranslateForPartner(sourceLang) {
  return PARTNER_SOURCE_LANGS.has(sanitizeLang(sourceLang));
}

export async function translateText(env, text, options = {}) {
  const originalText = asTrimmedString(text);
  const sourceLang = sanitizeLang(options.sourceLang || options.source_lang || 'de');
  const targetLang = sanitizeLang(options.targetLang || options.target_lang || 'de');
  if (!originalText) return fallbackResult(originalText, sourceLang);
  if (sourceLang === targetLang) {
    return {
      translated: false,
      originalText,
      translatedText: originalText,
      sourceLang
    };
  }

  try {
    const deepl = await translateWithDeepL(env, originalText, sourceLang, targetLang);
    if (deepl) {
      return { translated: true, originalText, translatedText: deepl, sourceLang, provider: 'deepl' };
    }
  } catch {
    // Fall through to Workers AI or the original text.
  }

  try {
    const ai = await translateWithWorkersAi(env, originalText, sourceLang, targetLang);
    if (ai) {
      return { translated: true, originalText, translatedText: ai, sourceLang, provider: 'workers-ai' };
    }
  } catch {
    // Intake and partner mail must continue with the original text.
  }

  return fallbackResult(originalText, sourceLang);
}

export async function translateForPartnerEmail(env, request) {
  const originalText = asTrimmedString(request && request.description);
  const sourceLang = sanitizeLang((request && (request.language || request.lang)) || 'de');
  if (!originalText || !shouldTranslateForPartner(sourceLang)) {
    return fallbackResult(originalText, sourceLang);
  }
  return translateText(env, originalText, { sourceLang, targetLang: 'de' });
}
