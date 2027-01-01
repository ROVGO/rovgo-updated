import { sha256Hex } from './crypto.js';
import { safeFirst, safeRun } from './db.js';
import { asTrimmedString } from './platform.js';

export const DEDUP_WINDOW_MS = 10 * 60 * 1000;

const JUNK_PHONES = new Set([
  '123456789',
  '1234567890',
  '0123456789',
  '111111111',
  '000000000',
  '1234567',
  '7654321'
]);

export function clientIpFromRequest(request) {
  if (!request || !request.headers) return 'unknown';
  const cf = request.headers.get('CF-Connecting-IP');
  if (cf && cf.trim()) return cf.trim().slice(0, 64);
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim().slice(0, 64);
  return 'unknown';
}

export function normalizePhoneDigits(value) {
  return asTrimmedString(value).replace(/[^\d+]/g, '');
}

function digitsOnly(value) {
  return asTrimmedString(value).replace(/\D/g, '');
}

function allIdentical(digits) {
  return digits.length > 0 && /^(\d)\1+$/.test(digits);
}

function isSequential(digits) {
  if (digits.length < 7) return false;
  const ascending = '01234567890123456789';
  const descending = '98765432109876543210';
  return ascending.includes(digits) || descending.includes(digits);
}

export function validateSpamPhone(value) {
  const raw = asTrimmedString(value);
  if (!raw) return { ok: true, empty: true, phone: '' };

  if (raw.length < 6 || raw.length > 32) {
    return { ok: false, error: 'customer_phone is invalid' };
  }
  if (!/^[+0-9()[\] .\-\/]{6,32}$/.test(raw)) {
    return { ok: false, error: 'customer_phone is invalid' };
  }

  const compact = normalizePhoneDigits(raw);
  let digits = digitsOnly(raw);

  if (compact.startsWith('+')) {
    digits = digitsOnly(compact.slice(1));
  }

  if (digits.startsWith('0041')) digits = digits.slice(2);
  if (digits.startsWith('41') && (compact.startsWith('+41') || compact.startsWith('0041') || raw.replace(/\s/g, '').startsWith('+41'))) {
    let national = digits.slice(2);
    if (national.startsWith('0')) national = national.slice(1);
    if (national.length !== 9) {
      return { ok: false, error: 'customer_phone is invalid' };
    }
    digits = `41${national}`;
  } else if (digits.startsWith('0') && digits.length === 10) {
    digits = `41${digits.slice(1)}`;
  }

  if (digits.length < 8 || digits.length > 15) {
    return { ok: false, error: 'customer_phone is invalid' };
  }
  if (allIdentical(digits) || allIdentical(digits.slice(-9))) {
    return { ok: false, error: 'customer_phone is invalid' };
  }
  if (JUNK_PHONES.has(digits) || JUNK_PHONES.has(digitsOnly(raw))) {
    return { ok: false, error: 'customer_phone is invalid' };
  }
  if (isSequential(digitsOnly(raw)) || isSequential(digits)) {
    return { ok: false, error: 'customer_phone is invalid' };
  }

  const swiss = digits.startsWith('41') && digits.length === 11;
  const international = compact.startsWith('+') || compact.startsWith('00') || swiss || digits.length >= 8;
  if (!international) {
    return { ok: false, error: 'customer_phone is invalid' };
  }

  return { ok: true, empty: false, phone: raw };
}

export function normalizeRequestSignature(record = {}) {
  const email = asTrimmedString(record.customer_email).toLowerCase();
  const phone = digitsOnly(record.customer_phone);
  const description = asTrimmedString(record.description).toLowerCase().replace(/\s+/g, ' ');
  const city = asTrimmedString(record.city).toLowerCase();
  return [email, phone, description, city].join('|');
}

export async function enforceIpDuplicateWindow(env, request, record, now = Date.now()) {
  const ip = clientIpFromRequest(request);
  const ipHash = await sha256Hex(ip);
  const signatureHash = await sha256Hex(normalizeRequestSignature(record));
  const dedupKey = `${ipHash}:${signatureHash}`;

  await safeRun(
    env,
    `DELETE FROM request_dedup WHERE created_at < ?`,
    [now - DEDUP_WINDOW_MS]
  );

  const existing = await safeFirst(
    env,
    `SELECT created_at FROM request_dedup WHERE dedup_key = ? LIMIT 1`,
    [dedupKey]
  );
  if (existing.ok && existing.row) {
    const age = now - Number(existing.row.created_at || 0);
    if (age >= 0 && age < DEDUP_WINDOW_MS) {
      const retryAfter = Math.max(1, Math.ceil((DEDUP_WINDOW_MS - age) / 1000));
      return { ok: false, status: 429, retry_after: retryAfter, duplicate: true };
    }
  }

  // Also reject a burst of different payloads from the same IP inside the window
  // when the normalized signature matches a recent submission.
  const recentIp = await safeFirst(
    env,
    `SELECT created_at FROM request_dedup
     WHERE ip_hash = ? AND signature_hash = ? AND created_at >= ?
     ORDER BY created_at DESC LIMIT 1`,
    [ipHash, signatureHash, now - DEDUP_WINDOW_MS]
  );
  if (recentIp.ok && recentIp.row) {
    const age = now - Number(recentIp.row.created_at || 0);
    const retryAfter = Math.max(1, Math.ceil((DEDUP_WINDOW_MS - age) / 1000));
    return { ok: false, status: 429, retry_after: retryAfter, duplicate: true };
  }

  await safeRun(
    env,
    `INSERT OR REPLACE INTO request_dedup (dedup_key, ip_hash, signature_hash, created_at)
     VALUES (?, ?, ?, ?)`,
    [dedupKey, ipHash, signatureHash, now]
  );

  return { ok: true, ip_hash: ipHash, signature_hash: signatureHash };
}

export async function applySpamShield(env, request, record) {
  if (record && record.customer_phone) {
    const phone = validateSpamPhone(record.customer_phone);
    if (!phone.ok) {
      return { ok: false, status: 400, errors: [phone.error] };
    }
  }

  const duplicate = await enforceIpDuplicateWindow(env, request, record);
  if (!duplicate.ok) {
    return {
      ok: false,
      status: 429,
      retry_after: duplicate.retry_after,
      errors: ['Duplicate request from this network. Please retry later.']
    };
  }
  return { ok: true };
}
