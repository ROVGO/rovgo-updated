import { asTrimmedString } from './platform.js';
import { validateHttpsWebhookUrl, validateTelegramChatId } from './ssrf.js';

const ALERT_TIMEOUT_MS = 4000;

async function fetchWithTimeout(url, options, timeoutMs = ALERT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function partnerAlertsEnabled(partner) {
  return Number(partner && partner.instant_alerts_enabled) === 1;
}

export async function sendTelegramAlert(env, partner, payload) {
  const token = env && env.TELEGRAM_BOT_TOKEN ? String(env.TELEGRAM_BOT_TOKEN).trim() : '';
  const chat = validateTelegramChatId(partner && partner.telegram_chat_id);
  if (!token || !chat.ok || !chat.chatId) return { ok: false, skipped: true };
  const text = [
    'ROVGO.CH · Neue Anfrage',
    `Service: ${payload.service || '-'}`,
    `Ort: ${payload.city || '-'}`,
    `Auftragsnummer: ${payload.tracking_id || '-'}`,
    payload.accept_url ? `Jetzt annehmen: ${payload.accept_url}` : ''
  ].filter(Boolean).join('\n');
  const body = {
    chat_id: chat.chatId,
    text,
    disable_web_page_preview: true
  };
  if (payload.accept_url) {
    body.reply_markup = {
      inline_keyboard: [[{ text: 'Jetzt annehmen', url: payload.accept_url }]]
    };
  }
  try {
    const response = await fetchWithTimeout(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { ok: response.ok, skipped: false, status: response.status };
  } catch {
    return { ok: false, skipped: false };
  }
}

export async function sendWhatsAppWebhook(partner, payload) {
  const check = validateHttpsWebhookUrl(partner && partner.whatsapp_webhook_url);
  if (!check.ok || !check.url) return { ok: false, skipped: true };
  try {
    const response = await fetchWithTimeout(check.url, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'rovgo.new_request',
        service: payload.service || '',
        city: payload.city || '',
        tracking_id: payload.tracking_id || '',
        accept_url: payload.accept_url || '',
        timestamp: payload.timestamp || new Date().toISOString()
      })
    });
    return { ok: response.ok, skipped: false, status: response.status };
  } catch {
    return { ok: false, skipped: false };
  }
}

export async function dispatchInstantAlerts(env, { partner, request, acceptUrl }) {
  if (!partnerAlertsEnabled(partner)) {
    return { telegram: { skipped: true }, whatsapp: { skipped: true } };
  }
  const payload = {
    service: asTrimmedString(request && (request.sector || request.category)),
    city: asTrimmedString(request && request.city),
    tracking_id: asTrimmedString(request && request.tracking_id),
    accept_url: asTrimmedString(acceptUrl),
    timestamp: new Date().toISOString()
  };
  const telegram = partner.telegram_chat_id
    ? await sendTelegramAlert(env, partner, payload)
    : { skipped: true };
  const whatsapp = partner.whatsapp_webhook_url
    ? await sendWhatsAppWebhook(partner, payload)
    : { skipped: true };
  return { telegram, whatsapp };
}

export function scheduleInstantAlerts(env, details, runtime = {}) {
  const task = dispatchInstantAlerts(env, details).catch(() => ({
    telegram: { ok: false },
    whatsapp: { ok: false }
  }));
  if (runtime && typeof runtime.waitUntil === 'function') {
    runtime.waitUntil(task);
    return task;
  }
  return task;
}
