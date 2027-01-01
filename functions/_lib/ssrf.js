import { asTrimmedString } from './platform.js';

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  '0.0.0.0'
]);

const IPV6_ULA_OR_LINK_LOCAL = /^(fe[89ab][0-9a-f]:|f[cd][0-9a-f]{2}:)/i;

function ipv4ToInt(ip) {
  const parts = String(ip).split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return null;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function inCidr(ipInt, base, bits) {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipInt & mask) === (base & mask);
}

function mappedIpv4FromHex(host) {
  const match = String(host).toLowerCase().match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!match) return '';
  const hi = Number.parseInt(match[1], 16);
  const lo = Number.parseInt(match[2], 16);
  if (!Number.isFinite(hi) || !Number.isFinite(lo)) return '';
  return `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
}

export function isPrivateOrReservedIp(hostname) {
  const host = asTrimmedString(hostname).toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === '::1' || host === '::' || host === '0:0:0:0:0:0:0:1') return true;
  if (host.includes(':') && IPV6_ULA_OR_LINK_LOCAL.test(host)) return true;
  if (host.startsWith('::ffff:')) return true;

  const mappedDotted = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  const ipv4 = mappedDotted ? mappedDotted[1] : (mappedIpv4FromHex(host) || host);
  const ipInt = ipv4ToInt(ipv4);
  if (ipInt == null) return false;

  return (
    inCidr(ipInt, ipv4ToInt('127.0.0.0'), 8) ||
    inCidr(ipInt, ipv4ToInt('10.0.0.0'), 8) ||
    inCidr(ipInt, ipv4ToInt('172.16.0.0'), 12) ||
    inCidr(ipInt, ipv4ToInt('192.168.0.0'), 16) ||
    inCidr(ipInt, ipv4ToInt('169.254.0.0'), 16) ||
    inCidr(ipInt, ipv4ToInt('0.0.0.0'), 8)
  );
}

export function isBlockedHostname(hostname) {
  const host = asTrimmedString(hostname).toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (BLOCKED_HOSTS.has(host)) return true;
  if (host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === 'localhost' || host.includes('localhost')) return true;
  return isPrivateOrReservedIp(host);
}

export function validateHttpsWebhookUrl(value) {
  const raw = asTrimmedString(value);
  if (!raw) return { ok: true, url: '' };
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: 'whatsapp_webhook_url must be a valid https URL' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'whatsapp_webhook_url must use https' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'whatsapp_webhook_url must not include credentials' };
  }
  if (isBlockedHostname(parsed.hostname)) {
    return { ok: false, error: 'whatsapp_webhook_url is not allowed' };
  }
  return { ok: true, url: parsed.toString() };
}

export function validateTelegramChatId(value) {
  const raw = asTrimmedString(value);
  if (!raw) return { ok: true, chatId: '' };
  if (!/^-?\d+$/.test(raw)) {
    return { ok: false, error: 'telegram_chat_id must be a numeric chat id' };
  }
  return { ok: true, chatId: raw };
}
