import { constantTimeEqual, hmacSha256Hex } from './crypto.js';
import { ensureSchemaForEnv, hasDb, safeFirst } from './db.js';
import {
  asTrimmedString,
  buildRepeatRequestUrl,
  isValidEmail,
  sanitizeLang
} from './platform.js';

export const REQUEST_STATUS_ERROR = 'Request not found or verification email does not match';
const DUMMY_STATUS_EMAIL = 'missing-request@invalid.invalid';
const APPOINTMENT_STATUSES = new Set(['proposed', 'confirmed', 'completed']);

export function normalizeTrackingNumber(value) {
  const raw = asTrimmedString(value).toUpperCase().replace(/\s+/g, '');
  if (!raw) return '';
  const stripped = raw.replace(/^ROVGO-/, '').replace(/^ROV-/, '');
  if (/^(?:[0-9]{4,12}|L[A-F0-9]{20})$/.test(stripped)) return stripped;
  return '';
}

function requestStageLabel(status) {
  const value = asTrimmedString(status).toLowerCase();
  if (value === 'received' || value === 'open') return 'received';
  if (value === 'matching') return 'matching';
  if (value === 'accepted') return 'accepted';
  if (value === 'completed') return 'completed';
  return value || 'received';
}

function appointmentStage(status) {
  const value = asTrimmedString(status).toLowerCase();
  return APPOINTMENT_STATUSES.has(value) ? value : 'none';
}

export async function lookupRequestStatus(input, env) {
  const trackingNumber = normalizeTrackingNumber(input && (input.tracking_number || input.tracking_id));
  const customerEmail = asTrimmedString(input && input.customer_email).toLowerCase();
  if (!trackingNumber || !isValidEmail(customerEmail)) {
    return { ok: false, status: 400, error: 'tracking_number and a valid customer_email are required' };
  }
  if (!hasDb(env)) {
    return { ok: false, status: 503, error: 'Database is unavailable' };
  }

  await ensureSchemaForEnv(env);
  const found = await safeFirst(
    env,
    `SELECT id, tracking_id, customer_email, status, sector, category, city, created_at, lang, language, matching_mode
     FROM requests
     WHERE tracking_id = ? OR tracking_id = ?
     LIMIT 1`,
    [trackingNumber, `ROV-${trackingNumber}`]
  );
  if (!found.ok) {
    return { ok: false, status: 503, error: 'Database is unavailable' };
  }
  if (!found.row && /^L[A-F0-9]{20}$/.test(trackingNumber)) {
    const lead = await safeFirst(
      env,
      `SELECT l.tracking_id, l.sector, l.city, l.verified_at, c.email_hash
       FROM paid_leads l JOIN lead_otp_challenges c ON c.id = l.otp_challenge_id
       WHERE l.tracking_id = ? LIMIT 1`,
      [trackingNumber]
    );
    const verificationSecret = asTrimmedString(env.LEAD_OTP_SECRET || env.MATCH_TOKEN_SECRET);
    if (!verificationSecret) return { ok: false, status: 503, error: 'Request verification is unavailable' };
    const submittedHash = await hmacSha256Hex(verificationSecret, `lead-email:${customerEmail}`);
    const storedHash = lead.row
      ? asTrimmedString(lead.row.email_hash)
      : await hmacSha256Hex(verificationSecret, `lead-email:${DUMMY_STATUS_EMAIL}`);
    const emailMatches = await constantTimeEqual(submittedHash, storedHash);
    if (!lead.ok) return { ok: false, status: 503, error: 'Database is unavailable' };
    if (!lead.row || !emailMatches) {
      return { ok: false, status: 404, error: REQUEST_STATUS_ERROR };
    }
    const sector = asTrimmedString(lead.row.sector);
    const city = asTrimmedString(lead.row.city);
    const payload = {
      ok: true,
      tracking_number: lead.row.tracking_id,
      status: 'matching',
      sector,
      created_at: lead.row.verified_at || '',
      matched_partners_count: 0,
      matching_mode: 'paid-lead'
    };
    if (city) payload.city = city;
    return payload;
  }

  const storedEmail = found.row
    ? asTrimmedString(found.row.customer_email).toLowerCase()
    : DUMMY_STATUS_EMAIL;
  const emailMatches = await constantTimeEqual(customerEmail, storedEmail || DUMMY_STATUS_EMAIL);
  if (!found.row || !emailMatches) {
    return { ok: false, status: 404, error: REQUEST_STATUS_ERROR };
  }

  const requestId = Number(found.row.id);
  const trackingId = asTrimmedString(found.row.tracking_id) || trackingNumber;
  const sector = asTrimmedString(found.row.sector || found.row.category);
  const city = asTrimmedString(found.row.city);
  const lang = sanitizeLang(found.row.lang || found.row.language);

  const matchCount = await safeFirst(
    env,
    `SELECT COUNT(*) AS total FROM matches WHERE request_id = ?`,
    [requestId]
  );
  const appointment = await safeFirst(
    env,
    `SELECT status FROM appointments
     WHERE order_tracking_id = ? OR order_tracking_id = ?
     ORDER BY id DESC
     LIMIT 1`,
    [trackingId, trackingNumber]
  );
  const certificate = await safeFirst(
    env,
    `SELECT verification_code FROM work_certificates
     WHERE order_tracking_id = ? OR order_tracking_id = ?
     ORDER BY id DESC
     LIMIT 1`,
    [trackingId, trackingNumber]
  );

  const payload = {
    ok: true,
    tracking_number: trackingId,
    status: requestStageLabel(found.row.status),
    sector,
    created_at: found.row.created_at || '',
    matched_partners_count: matchCount.ok && matchCount.row ? Number(matchCount.row.total) || 0 : 0,
    matching_mode: asTrimmedString(found.row.matching_mode) || '',
    appointment_status: appointment.ok && appointment.row
      ? appointmentStage(appointment.row.status)
      : 'none',
    repeat_request_url: buildRepeatRequestUrl({ sector, city, lang })
  };
  if (city) payload.city = city;
  if (certificate.ok && certificate.row && certificate.row.verification_code) {
    payload.certificate_code = certificate.row.verification_code;
  }
  return payload;
}
