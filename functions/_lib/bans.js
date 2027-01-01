import { sha256Hex } from './crypto.js';
import { safeFirst } from './db.js';
import { asTrimmedString } from './platform.js';

export function normalizeEmailIdentity(value) {
  return asTrimmedString(value).toLowerCase();
}

export function normalizePhoneIdentity(value) {
  const digits = asTrimmedString(value).replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length >= 9) return `41${digits.slice(1)}`;
  return digits;
}

export async function hashIdentity(value, type) {
  const normalized = type === 'phone' ? normalizePhoneIdentity(value) : normalizeEmailIdentity(value);
  if (!normalized) return '';
  return sha256Hex(`${type}:${normalized}`);
}

export async function isIdentityBanned(env, { email, phone } = {}) {
  const hashes = [];
  if (email) {
    const hash = await hashIdentity(email, 'email');
    if (hash) hashes.push(hash);
  }
  if (phone) {
    const hash = await hashIdentity(phone, 'phone');
    if (hash) hashes.push(hash);
  }
  for (const hash of hashes) {
    const found = await safeFirst(
      env,
      `SELECT id FROM banned_identities WHERE identity_hash = ? LIMIT 1`,
      [hash]
    );
    if (found.ok && found.row) return true;
    const suspended = await safeFirst(
      env,
      `SELECT id FROM strike_reports
       WHERE (target_email_hash = ? OR target_phone_hash = ?)
         AND status = 'approved' AND resulting_strike_level = 2
         AND reviewed_at >= datetime('now', '-14 days')
       LIMIT 1`,
      [hash, hash]
    );
    if (suspended.ok && suspended.row) return true;
  }
  return false;
}

export function isPartnerSuspendedOrBanned(row, now = Date.now()) {
  if (!row) return false;
  if (Number(row.banned) === 1) return true;
  const until = asTrimmedString(row.suspended_until);
  if (!until) return false;
  const parsed = Date.parse(until);
  return Number.isFinite(parsed) && parsed > now;
}

export async function recordBannedIdentity(env, { value, type, reason }) {
  const hash = await hashIdentity(value, type);
  if (!hash) return { ok: false };
  const { safeRun } = await import('./db.js');
  return safeRun(
    env,
    `INSERT OR IGNORE INTO banned_identities (identity_hash, identity_type, reason) VALUES (?, ?, ?)`,
    [hash, type, asTrimmedString(reason).slice(0, 200) || 'ban']
  );
}
