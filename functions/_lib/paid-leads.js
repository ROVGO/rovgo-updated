import { sendBrevoEmail, escapeHtml } from './brevo.js';
import { base64UrlEncode, constantTimeEqual, hmacSha256Hex, hexToBytes, randomToken } from './crypto.js';
import { ensureSchemaForEnv, hasDb, safeAll, safeFirst, safeRun } from './db.js';
import { CONTACT_EMAIL, asTrimmedString, isValidEmail, sanitizeLimited } from './platform.js';
import { vipPriceForCountry } from './pricing.js';
import { isIdentityBanned } from './bans.js';
import { readIdempotencyKey } from './agent-write.js';
import { validateInstantRequest } from './instant-request.js';
import { validateQuickRequest } from './quick-request.js';
import { applySpamShield, clientIpFromRequest } from './spam-shield.js';
import { maskAiText } from '../../public/rovgo-ai-privacy.js';

const OTP_TTL_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_HOURLY_LIMIT = 3;

function encryptionKey(env) {
  const key = hexToBytes(asTrimmedString(env && env.LEAD_ENCRYPTION_KEY));
  return key && key.length === 32 ? key : null;
}

function otpSecret(env) {
  return asTrimmedString(env && (env.LEAD_OTP_SECRET || env.MATCH_TOKEN_SECRET));
}

export function citySlug(value) {
  return asTrimmedString(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

async function encryptJson(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    new TextEncoder().encode(JSON.stringify(value))
  );
  return `${base64UrlEncode(iv)}.${base64UrlEncode(new Uint8Array(ciphertext))}`;
}

async function decryptJson(key, value) {
  const [ivValue, ciphertextValue] = String(value || '').split('.');
  if (!ivValue || !ciphertextValue) throw new Error('Invalid encrypted lead payload');
  const decode = (part) => {
    const raw = part.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(raw + '='.repeat((4 - raw.length % 4) % 4));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  };
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'AES-GCM' }, false, ['decrypt']);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(ivValue) },
    cryptoKey,
    decode(ciphertextValue)
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}

function makeOtp() {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return String(value[0] % 1_000_000).padStart(6, '0');
}

function otpRemainingSeconds(expiresAt) {
  const expiry = Date.parse(`${String(expiresAt || '').replace(' ', 'T')}Z`);
  return Number.isFinite(expiry) ? Math.max(0, Math.ceil((expiry - Date.now()) / 1000)) : 0;
}

function safeSummary(value, personalValues = []) {
  let summary = maskAiText(sanitizeLimited(value, 4000, ''))
    .replace(/\b(?:\d[ -]*?){13,19}\b/g, '[redacted]')
    .slice(0, 4000);
  for (const valueToMask of personalValues) {
    const personal = asTrimmedString(valueToMask);
    if (personal.length < 3) continue;
    const escaped = personal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    summary = summary.replace(new RegExp(escaped, 'ig'), '[redacted]');
  }
  return summary.slice(0, 600);
}

function otpEmail(code, lang) {
  const arabic = String(lang || '').toLowerCase().startsWith('ar');
  const subject = arabic ? 'ROVGO · رمز تأكيد الطلب' : 'ROVGO · Your request verification code';
  const text = arabic
    ? `رمز تأكيد طلبك هو ${code}. تنتهي صلاحيته خلال ${OTP_TTL_MINUTES} دقائق. إذا لم تطلبه، تجاهل هذه الرسالة.`
    : `Your request verification code is ${code}. It expires in ${OTP_TTL_MINUTES} minutes. If you did not request it, ignore this email.`;
  const html = `<p>${escapeHtml(text)}</p>`;
  return { subject, text, html };
}

async function matchingBusinesses(env, lead) {
  const [partners, providers] = await Promise.all([
    safeAll(env, `SELECT id, company_name, email, sector, city, country, status, banned FROM partners WHERE LOWER(status) = 'active' AND COALESCE(banned, 0) = 0 AND LOWER(COALESCE(country, 'CH')) = ? LIMIT 500`, [lead.country.toLowerCase()]),
    safeAll(env, `SELECT id, company_name, email, COALESCE(sector, category) AS sector, city, country, status, banned FROM providers WHERE LOWER(status) = 'active' AND COALESCE(banned, 0) = 0 AND LOWER(COALESCE(country, 'CH')) = ? LIMIT 500`, [lead.country.toLowerCase()])
  ]);
  const seen = new Set();
  return [...(partners.rows || []), ...(providers.rows || [])].filter((business) => {
    const email = asTrimmedString(business.email).toLowerCase();
    if (!isValidEmail(email) || seen.has(email)) return false;
    if (citySlug(business.city) !== lead.city_slug) return false;
    const sector = asTrimmedString(business.sector).toLowerCase();
    if (!sector || (sector !== lead.sector.toLowerCase() &&
        !sector.includes(lead.sector.toLowerCase()) && !lead.sector.toLowerCase().includes(sector))) return false;
    seen.add(email);
    return true;
  });
}

async function notifyBusinessesOfLead(env, lead) {
  const businesses = await matchingBusinesses(env, lead);
  const subject = 'ROVGO · New verified request in your area';
  const summary = lead.public_summary || 'Customer details are hidden until unlock.';
  const area = [lead.postal_code, lead.city].filter(Boolean).join(' ');
  const text = [
    'A customer verified a new request in your area.',
    `Area: ${area}`,
    `Profession: ${lead.sector}`,
    `Budget: ${lead.budget_range || 'Not specified'}`,
    `Request: ${summary}`,
    'Customer name and contact details are hidden. The first three paid unlocks receive them.'
  ].join('\n');
  const html = `<p>A customer verified a new request in your area.</p>
    <p><strong>Area:</strong> ${escapeHtml(area)}<br>
    <strong>Profession:</strong> ${escapeHtml(lead.sector)}<br>
    <strong>Budget:</strong> ${escapeHtml(lead.budget_range || 'Not specified')}</p>
    <p>${escapeHtml(summary)}</p>
    <p>Customer name and contact details are hidden. The first three paid unlocks receive them.</p>
    <p><a href="https://rovgo.ch/partner/portal?lead=${encodeURIComponent(lead.id)}">View request</a></p>`;
  const results = await Promise.all(businesses.map((business) => sendBrevoEmail(env, {
    sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
    to: [{ email: business.email, name: business.company_name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject,
    htmlContent: html,
    textContent: text
  })));
  return { matched: businesses.length, notified: results.filter((result) => result && result.ok).length };
}

export async function startLeadOtp(env, body = {}, runtime = {}) {
  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available' };

  const validation = runtime.quick ? validateQuickRequest(body) : validateInstantRequest(body);
  if (validation.honeypot) return { ok: true, ignored: true };
  if (!validation.ok) return { ok: false, status: 400, errors: validation.errors };
  const record = validation.record;
  if (!record.customer_email || !isValidEmail(record.customer_email)) {
    return { ok: false, status: 400, error: 'A valid email address is required for OTP verification' };
  }
  if (!record.city || record.city === 'Switzerland' || !record.sector || record.sector === 'ROVGO') {
    return { ok: false, status: 400, error: 'A specific city and profession are required for lead matching' };
  }

  const key = encryptionKey(env);
  const secret = otpSecret(env);
  if (!key || !secret) {
    return { ok: false, status: 503, error: 'Lead encryption and OTP secrets must be configured' };
  }

  const idempotencyKey = readIdempotencyKey(runtime.request, body);
  const idempotencyHash = idempotencyKey
    ? await hmacSha256Hex(secret, [
      'lead-idempotency',
      clientIpFromRequest(runtime.request),
      record.customer_email.toLowerCase(),
      idempotencyKey
    ].join('|'))
    : '';
  if (idempotencyHash) {
    let existing = await safeFirst(
      env,
      `SELECT id, expires_at, verified_at FROM lead_otp_challenges WHERE idempotency_hash = ? LIMIT 1`,
      [idempotencyHash]
    );
    if (existing.ok && existing.row && otpRemainingSeconds(existing.row.expires_at) > 0) {
      if (existing.row.verified_at) {
        const verified = await safeFirst(
          env,
          `SELECT id, tracking_id FROM paid_leads WHERE otp_challenge_id = ? LIMIT 1`,
          [existing.row.id]
        );
        if (verified.ok && verified.row) {
          return {
            ok: true,
            challenge_id: existing.row.id,
            lead_id: verified.row.id,
            tracking_id: verified.row.tracking_id,
            status: 'VERIFIED',
            replayed: true
          };
        }
      }
      const remaining = otpRemainingSeconds(existing.row.expires_at);
      return {
        ok: true,
        challenge_id: existing.row.id,
        status: 'OTP_SENT',
        expires_in_seconds: remaining,
        replayed: true
      };
    }
    if (existing.ok && existing.row) {
      await safeRun(env, `DELETE FROM lead_otp_challenges WHERE id = ?`, [existing.row.id]);
    }
  }

  const shielded = await applySpamShield(env, runtime.request, record);
  if (!shielded.ok) {
    return {
      ok: false,
      status: shielded.status,
      errors: shielded.errors,
      retry_after: shielded.retry_after
    };
  }
  if (await isIdentityBanned(env, { email: record.customer_email, phone: record.customer_phone })) {
    return { ok: false, status: 403, error: 'Request cannot be processed' };
  }

  const emailHash = await hmacSha256Hex(secret, `lead-email:${record.customer_email.toLowerCase()}`);
  const recent = await safeFirst(
    env,
    `SELECT COUNT(*) AS count FROM lead_otp_challenges WHERE email_hash = ? AND created_at > datetime('now', '-1 hour')`,
    [emailHash]
  );
  if (!recent.ok) return { ok: false, status: 503, error: 'OTP rate limit could not be checked' };
  if (Number(recent.row && recent.row.count) >= OTP_HOURLY_LIMIT) {
    return { ok: false, status: 429, error: 'Too many verification codes requested. Try again later.' };
  }

  const id = randomToken(24);
  const code = makeOtp();
  const payload = {
    ...record,
    referred_by: sanitizeLimited(body.referred_by || body.ref, 48, ''),
    budget_range: sanitizeLimited(body.budget_range || body.budgetRange, 80, ''),
    public_summary: safeSummary(record.description, [record.customer_name, record.customer_email, record.customer_phone])
  };
  const payloadEnc = await encryptJson(key, payload);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000).toISOString().slice(0, 19).replace('T', ' ');
  const otpHash = await hmacSha256Hex(secret, `${id}:${code}`);
  const inserted = await safeRun(
    env,
    `INSERT INTO lead_otp_challenges (id, otp_hash, payload_enc, email_hash, idempotency_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, otpHash, payloadEnc, emailHash, idempotencyHash || null, expiresAt]
  );
  if (!inserted.ok) {
    if (idempotencyHash) {
      const raced = await safeFirst(
        env,
        `SELECT id, expires_at FROM lead_otp_challenges WHERE idempotency_hash = ? LIMIT 1`,
        [idempotencyHash]
      );
      if (raced.ok && raced.row) {
        return {
          ok: true,
          challenge_id: raced.row.id,
          status: 'OTP_SENT',
          expires_in_seconds: otpRemainingSeconds(raced.row.expires_at),
          replayed: true
        };
      }
    }
    return { ok: false, status: 503, error: 'Could not create OTP challenge' };
  }

  const email = otpEmail(code, record.language);
  let sent;
  try {
    sent = await sendBrevoEmail(env, {
      sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
      to: [{ email: record.customer_email, name: record.customer_name }],
      replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
      subject: email.subject,
      htmlContent: email.html,
      textContent: email.text
    });
  } catch {
    sent = { ok: false };
  }
  if (!sent || !sent.ok) {
    await safeRun(env, `DELETE FROM lead_otp_challenges WHERE id = ?`, [id]);
    return { ok: false, status: 503, error: 'OTP email could not be sent' };
  }
  return { ok: true, challenge_id: id, status: 'OTP_SENT', expires_in_seconds: OTP_TTL_MINUTES * 60 };
}

export async function verifyLeadOtp(env, challengeId, enteredCode) {
  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available' };
  const key = encryptionKey(env);
  const secret = otpSecret(env);
  if (!key || !secret) {
    return { ok: false, status: 503, error: 'Lead encryption and OTP secrets must be configured' };
  }
  const id = asTrimmedString(challengeId);
  const code = asTrimmedString(enteredCode);
  if (!/^[a-f0-9]{48}$/.test(id) || !/^\d{6}$/.test(code)) {
    return { ok: false, status: 400, error: 'Invalid challenge or verification code' };
  }

  const existing = await safeFirst(env, `SELECT * FROM paid_leads WHERE otp_challenge_id = ? LIMIT 1`, [id]);
  if (existing.ok && existing.row) {
    return { ok: true, lead_id: existing.row.id, tracking_id: existing.row.tracking_id, status: 'VERIFIED' };
  }

  let challenge = await safeFirst(env, `SELECT * FROM lead_otp_challenges WHERE id = ? LIMIT 1`, [id]);
  if (!challenge.ok || !challenge.row) return { ok: false, status: 400, error: 'Invalid or expired OTP' };
  if (!challenge.row.verified_at) {
    const attempt = await safeRun(
      env,
      `UPDATE lead_otp_challenges SET attempts = attempts + 1
       WHERE id = ? AND verified_at IS NULL AND expires_at > datetime('now') AND attempts < ?`,
      [id, OTP_MAX_ATTEMPTS]
    );
    if (!attempt.ok || Number(attempt.result && attempt.result.meta && attempt.result.meta.changes) !== 1) {
      return { ok: false, status: 400, error: 'OTP is expired, already used, or has too many attempts' };
    }
    challenge = await safeFirst(env, `SELECT * FROM lead_otp_challenges WHERE id = ? LIMIT 1`, [id]);
    if (!challenge.ok || !challenge.row) return { ok: false, status: 400, error: 'Invalid or expired OTP' };
  }
  const submittedHash = await hmacSha256Hex(secret, `${id}:${code}`);
  if (!await constantTimeEqual(submittedHash, challenge.row.otp_hash)) {
    return { ok: false, status: 400, error: 'Invalid or expired OTP' };
  }
  if (!challenge.row.verified_at) {
    const verified = await safeRun(
      env,
      `UPDATE lead_otp_challenges SET verified_at = datetime('now')
       WHERE id = ? AND verified_at IS NULL AND expires_at > datetime('now') AND attempts <= ?`,
      [id, OTP_MAX_ATTEMPTS]
    );
    if (!verified.ok || Number(verified.result && verified.result.meta && verified.result.meta.changes) !== 1) {
      return { ok: false, status: 409, error: 'OTP challenge was already processed' };
    }
  }

  let payload;
  try {
    payload = await decryptJson(key, challenge.row.payload_enc);
  } catch {
    return { ok: false, status: 500, error: 'Verified request could not be decrypted' };
  }
  const leadId = randomToken(16);
  const trackingId = `L${randomToken(10).toUpperCase()}`;
  const profession = asTrimmedString(payload.profession || payload.sector);
  const lead = {
    id: leadId,
    otp_challenge_id: id,
    tracking_id: trackingId,
    profession_id: profession,
    sector: asTrimmedString(payload.sector),
    city_slug: citySlug(payload.city),
    city: asTrimmedString(payload.city),
    postal_code: asTrimmedString(payload.postal_code),
    country: asTrimmedString(payload.country || 'CH').toUpperCase(),
    public_summary: safeSummary(payload.public_summary || payload.description, [
      payload.customer_name, payload.customer_email, payload.customer_phone
    ]),
    budget_range: asTrimmedString(payload.budget_range)
  };
  const identityEnc = await encryptJson(key, {
    customer_name: payload.customer_name,
    customer_email: payload.customer_email,
    customer_phone: payload.customer_phone,
    description: payload.description
  });
  const inserted = await safeRun(
    env,
    `INSERT INTO paid_leads
     (id, otp_challenge_id, tracking_id, profession_id, sector, city_slug, city, postal_code, country, public_summary, budget_range, identity_enc, referrer_partner_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT id FROM partners WHERE referral_code = ? LIMIT 1))`,
    [
      lead.id, lead.otp_challenge_id, lead.tracking_id, lead.profession_id, lead.sector,
      lead.city_slug, lead.city, lead.postal_code, lead.country, lead.public_summary,
      lead.budget_range, identityEnc, payload.referred_by || ''
    ]
  );
  if (!inserted.ok) {
    const raced = await safeFirst(env, `SELECT id, tracking_id FROM paid_leads WHERE otp_challenge_id = ? LIMIT 1`, [id]);
    if (raced.ok && raced.row) {
      return { ok: true, lead_id: raced.row.id, tracking_id: raced.row.tracking_id, status: 'VERIFIED' };
    }
    return { ok: false, status: 503, error: 'Verified request could not be stored' };
  }

  const notice = await notifyBusinessesOfLead(env, lead);
  return {
    ok: true,
    lead_id: lead.id,
    tracking_id: lead.tracking_id,
    status: 'VERIFIED',
    matched_businesses: notice.matched,
    notified_businesses: notice.notified
  };
}

export async function getLeadForPartner(env, leadId, partner) {
  if (asTrimmedString(partner.status).toLowerCase() !== 'active' || Number(partner.banned) === 1) {
    return { ok: false, status: 403, error: 'Active partner status is required' };
  }
  const found = await safeFirst(env, `SELECT * FROM paid_leads WHERE id = ? LIMIT 1`, [asTrimmedString(leadId)]);
  if (!found.ok || !found.row) return { ok: false, status: 404, error: 'Lead not found' };
  const lead = found.row;
  if (citySlug(partner.city) !== lead.city_slug ||
      asTrimmedString(partner.country || 'CH').toUpperCase() !== lead.country ||
      (asTrimmedString(partner.sector) && asTrimmedString(partner.sector).toLowerCase() !== lead.sector.toLowerCase())) {
    return { ok: false, status: 404, error: 'Lead not found' };
  }
  const unlock = await safeFirst(
    env,
    `SELECT status FROM lead_unlocks WHERE lead_id = ? AND partner_id = ? LIMIT 1`,
    [lead.id, partner.id]
  );
  const result = {
    id: lead.id,
    tracking_id: lead.tracking_id,
    city: lead.city,
    postal_code: lead.postal_code,
    sector: lead.sector,
    summary: lead.public_summary,
    budget_range: lead.budget_range,
    unlock_count: Number(lead.unlock_count),
    unlocked: Boolean(unlock.ok && unlock.row && unlock.row.status === 'unlocked')
  };
  if (!result.unlocked) return { ok: true, lead: result };
  const key = encryptionKey(env);
  if (!key) return { ok: false, status: 503, error: 'Lead encryption key is not configured' };
  try {
    result.contact = await decryptJson(key, lead.identity_enc);
  } catch {
    return { ok: false, status: 500, error: 'Lead contact details could not be decrypted' };
  }
  return { ok: true, lead: result };
}

async function createStripeSession(env, form) {
  const secret = asTrimmedString(env && env.STRIPE_SECRET_KEY);
  if (!secret) return { ok: false, status: 503, error: 'Stripe is not configured' };
  try {
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: form.toString()
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.id || !data.url) {
      return { ok: false, status: 502, error: 'Stripe checkout could not be created' };
    }
    return { ok: true, id: data.id, url: data.url };
  } catch {
    return { ok: false, status: 502, error: 'Stripe checkout is temporarily unavailable' };
  }
}

async function expireStripeSession(env, sessionId) {
  const secret = asTrimmedString(env && env.STRIPE_SECRET_KEY);
  if (!secret || !sessionId) return false;
  try {
    const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}` }
    });
    return response.ok;
  } catch {
    return false;
  }
}

function canAccessLead(lead, partner) {
  return citySlug(partner.city) === lead.city_slug
    && asTrimmedString(partner.country || 'CH').toUpperCase() === lead.country
    && asTrimmedString(partner.sector).toLowerCase() === lead.sector.toLowerCase();
}

export async function startLeadUnlockCheckout(env, leadId, partner) {
  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available' };
  if (asTrimmedString(partner.status).toLowerCase() !== 'active' || Number(partner.banned) === 1) {
    return { ok: false, status: 403, error: 'Active partner status is required' };
  }
  const amount = Number(env && env.LEAD_UNLOCK_PRICE_CHF);
  if (!Number.isFinite(amount) || amount < 0.5 || amount > 10000) {
    return { ok: false, status: 503, error: 'LEAD_UNLOCK_PRICE_CHF is not configured' };
  }
  const leadResult = await safeFirst(env, `SELECT * FROM paid_leads WHERE id = ? LIMIT 1`, [asTrimmedString(leadId)]);
  const lead = leadResult.row;
  if (!leadResult.ok || !lead || !canAccessLead(lead, partner)) {
    return { ok: false, status: 404, error: 'Lead not found' };
  }
  const prior = await safeFirst(
    env,
    `SELECT status, checkout_url FROM lead_unlocks WHERE lead_id = ? AND partner_id = ? LIMIT 1`,
    [lead.id, partner.id]
  );
  if (prior.ok && prior.row && prior.row.status === 'unlocked') {
    return { ok: true, unlocked: true, lead_id: lead.id };
  }
  if (prior.ok && prior.row && prior.row.status === 'pending' && prior.row.checkout_url) {
    return { ok: true, checkout_url: prior.row.checkout_url, resumed: true };
  }

  const reservation = await safeRun(
    env,
    `INSERT INTO lead_unlocks (lead_id, partner_id, status)
     SELECT ?, ?, 'pending'
     WHERE (SELECT unlock_count FROM paid_leads WHERE id = ?) < 3
     ON CONFLICT(lead_id, partner_id) DO NOTHING`,
    [lead.id, partner.id, lead.id]
  );
  const inserted = Number(reservation.result && reservation.result.meta && reservation.result.meta.changes);
  if (!reservation.ok) return { ok: false, status: 503, error: 'Lead slot could not be reserved' };
  if (inserted !== 1) {
    const current = await safeFirst(env, `SELECT unlock_count FROM paid_leads WHERE id = ? LIMIT 1`, [lead.id]);
    if (Number(current.row && current.row.unlock_count) >= 3) {
      return { ok: false, status: 409, error: 'LEAD_SLOTS_FULL' };
    }
    return { ok: false, status: 409, error: 'LEAD_UNLOCK_ALREADY_PENDING' };
  }
  const counted = await safeRun(
    env,
    `UPDATE paid_leads SET unlock_count = unlock_count + 1 WHERE id = ? AND unlock_count < 3
     AND EXISTS (SELECT 1 FROM lead_unlocks WHERE lead_id = ? AND partner_id = ? AND status = 'pending')`,
    [lead.id, lead.id, partner.id]
  );
  if (!counted.ok || Number(counted.result && counted.result.meta && counted.result.meta.changes) !== 1) {
    await safeRun(env, `DELETE FROM lead_unlocks WHERE lead_id = ? AND partner_id = ? AND status = 'pending'`, [lead.id, partner.id]);
    return { ok: false, status: 409, error: 'LEAD_SLOTS_FULL' };
  }

  const metadata = {
    rovgo_kind: 'lead_unlock',
    lead_id: lead.id,
    partner_id: String(partner.id),
    expected_amount_minor: String(Math.round(amount * 100))
  };
  const form = new URLSearchParams({
    mode: 'payment',
    customer_email: asTrimmedString(partner.email),
    client_reference_id: `${lead.id}:${partner.id}`,
    success_url: `https://rovgo.ch/partner/portal?lead=${encodeURIComponent(lead.id)}&unlock=success`,
    cancel_url: `https://rovgo.ch/partner/portal?lead=${encodeURIComponent(lead.id)}&unlock=cancelled`,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'chf',
    'line_items[0][price_data][unit_amount]': String(Math.round(amount * 100)),
    'line_items[0][price_data][product_data][name]': 'ROVGO verified lead contact unlock'
  });
  for (const [key, value] of Object.entries(metadata)) form.set(`metadata[${key}]`, value);
  const checkout = await createStripeSession(env, form);
  if (!checkout.ok) {
    await safeRun(env, `DELETE FROM lead_unlocks WHERE lead_id = ? AND partner_id = ? AND status = 'pending'`, [lead.id, partner.id]);
    await safeRun(env, `UPDATE paid_leads SET unlock_count = MAX(0, unlock_count - 1) WHERE id = ?`, [lead.id]);
    return checkout;
  }
  const saved = await safeRun(
    env,
    `UPDATE lead_unlocks SET stripe_session_id = ?, checkout_url = ? WHERE lead_id = ? AND partner_id = ? AND status = 'pending'`,
    [checkout.id, checkout.url, lead.id, partner.id]
  );
  if (!saved.ok || Number(saved.result && saved.result.meta && saved.result.meta.changes) !== 1) {
    const expired = await expireStripeSession(env, checkout.id);
    if (expired) {
      const removed = await safeRun(
        env,
        `DELETE FROM lead_unlocks WHERE lead_id = ? AND partner_id = ? AND status = 'pending'`,
        [lead.id, partner.id]
      );
      if (removed.ok && Number(removed.result && removed.result.meta && removed.result.meta.changes) === 1) {
        await safeRun(env, `UPDATE paid_leads SET unlock_count = MAX(0, unlock_count - 1) WHERE id = ?`, [lead.id]);
      }
    }
    return { ok: false, status: 503, error: 'Checkout reservation could not be saved' };
  }
  return { ok: true, checkout_url: checkout.url, stripe_session_id: checkout.id };
}

async function notifyUnlockedLead(env, lead, partnerId) {
  const partner = await safeFirst(env, `SELECT email, company_name FROM partners WHERE id = ? LIMIT 1`, [partnerId]);
  if (!partner.ok || !partner.row || !isValidEmail(partner.row.email)) return;
  const key = encryptionKey(env);
  if (!key) throw new Error('Lead encryption key is not configured');
  const identity = await decryptJson(key, lead.identity_enc);
  const text = [
    'Your ROVGO lead unlock is confirmed.',
    `Customer name: ${identity.customer_name || ''}`,
    `Customer email: ${identity.customer_email || ''}`,
    `Customer phone: ${identity.customer_phone || ''}`,
    `Request: ${identity.description || ''}`
  ].join('\n');
  const html = `<p>Your ROVGO lead unlock is confirmed.</p>
    <p><strong>Customer name:</strong> ${escapeHtml(identity.customer_name || '')}<br>
    <strong>Email:</strong> ${escapeHtml(identity.customer_email || '')}<br>
    <strong>Phone:</strong> ${escapeHtml(identity.customer_phone || '')}</p>
    <p>${escapeHtml(identity.description || '')}</p>`;
  await sendBrevoEmail(env, {
    sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
    to: [{ email: partner.row.email, name: partner.row.company_name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject: 'ROVGO · Lead contact unlocked',
    htmlContent: html,
    textContent: text
  });
}

async function notifyMissedLead(env, lead) {
  const unlocks = await safeAll(
    env,
    `SELECT partner_id FROM lead_unlocks WHERE lead_id = ? AND status = 'unlocked'`,
    [lead.id]
  );
  const unlocked = new Set((unlocks.rows || []).map((row) => Number(row.partner_id)));
  const businesses = (await matchingBusinesses(env, lead)).filter((business) => !unlocked.has(Number(business.id)));
  await Promise.all(businesses.map((business) => sendBrevoEmail(env, {
    sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
    to: [{ email: business.email, name: business.company_name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject: 'ROVGO · This lead has been claimed',
    textContent: 'This verified customer request has reached its three paid contact unlocks. You missed this opportunity.',
    htmlContent: '<p>This verified customer request has reached its three paid contact unlocks. You missed this opportunity.</p>'
  })));
}

export async function completeLeadUnlock(env, session, eventId) {
  const metadata = session && session.metadata || {};
  const leadId = asTrimmedString(metadata.lead_id);
  const partnerId = Number(metadata.partner_id);
  const expectedAmount = Number(metadata.expected_amount_minor);
  if (!leadId || !partnerId || !Number.isInteger(expectedAmount) ||
      asTrimmedString(session.payment_status) !== 'paid' ||
      Number(session.amount_total) !== expectedAmount ||
      asTrimmedString(session.currency).toUpperCase() !== 'CHF') {
    return { ok: false, status: 400, error: 'Lead unlock payment does not match checkout' };
  }
  const unlock = await safeFirst(
    env,
    `SELECT * FROM lead_unlocks WHERE lead_id = ? AND partner_id = ? AND stripe_session_id = ? LIMIT 1`,
    [leadId, partnerId, asTrimmedString(session.id)]
  );
  if (!unlock.ok || !unlock.row) return { ok: false, status: 404, error: 'Lead reservation not found' };
  if (unlock.row.status === 'unlocked') return { ok: true, duplicate: true };
  if (unlock.row.status !== 'pending') return { ok: false, status: 409, error: 'Lead reservation is not active' };
  const changed = await safeRun(
    env,
    `UPDATE lead_unlocks SET status = 'unlocked', stripe_event_id = ?, unlocked_at = datetime('now')
     WHERE id = ? AND status = 'pending'`,
    [eventId, unlock.row.id]
  );
  if (!changed.ok || Number(changed.result && changed.result.meta && changed.result.meta.changes) !== 1) {
    return { ok: false, status: 409, error: 'Lead unlock was already processed' };
  }
  const leadResult = await safeFirst(env, `SELECT * FROM paid_leads WHERE id = ? LIMIT 1`, [leadId]);
  if (!leadResult.ok || !leadResult.row) return { ok: false, status: 404, error: 'Lead not found' };
  await notifyUnlockedLead(env, leadResult.row, partnerId);
  const paidUnlocks = await safeFirst(
    env,
    `SELECT COUNT(*) AS count FROM lead_unlocks WHERE lead_id = ? AND status = 'unlocked'`,
    [leadId]
  );
  if (Number(paidUnlocks.row && paidUnlocks.row.count) >= 3) await notifyMissedLead(env, leadResult.row);
  return { ok: true, lead_id: leadId, partner_id: partnerId };
}

export async function expireLeadUnlock(env, sessionId) {
  const pending = await safeFirst(
    env,
    `SELECT id, lead_id, partner_id FROM lead_unlocks WHERE stripe_session_id = ? AND status = 'pending' LIMIT 1`,
    [asTrimmedString(sessionId)]
  );
  if (!pending.ok || !pending.row) return { ok: true, released: false };
  const removed = await safeRun(
    env,
    `DELETE FROM lead_unlocks WHERE id = ? AND status = 'pending'`,
    [pending.row.id]
  );
  if (removed.ok && Number(removed.result && removed.result.meta && removed.result.meta.changes) === 1) {
    await safeRun(env, `UPDATE paid_leads SET unlock_count = MAX(0, unlock_count - 1) WHERE id = ?`, [pending.row.lead_id]);
    return { ok: true, released: true };
  }
  return { ok: true, released: false };
}

export async function startVip499Checkout(env, partner, { allowPending = false } = {}) {
  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available' };
  const partnerStatus = asTrimmedString(partner.status).toLowerCase();
  if ((!['active', 'pending'].includes(partnerStatus) ||
      (partnerStatus === 'pending' && !allowPending)) || Number(partner.banned) === 1) {
    return { ok: false, status: 403, error: 'Active partner status is required' };
  }
  const city = asTrimmedString(partner.city);
  const profession = asTrimmedString(partner.sector);
  const cityKey = citySlug(city);
  if (!cityKey || !profession) return { ok: false, status: 400, error: 'Partner city and profession are required' };
  const currentSubscription = await safeFirst(
    env,
    `SELECT id FROM subscriptions WHERE partner_id = ? AND status = 'active' LIMIT 1`,
    [partner.id]
  );
  if (!currentSubscription.ok) return { ok: false, status: 503, error: 'Current subscription status could not be checked' };
  if (currentSubscription.row && asTrimmedString(partner.tier) !== 'VIP_499') {
    return { ok: false, status: 409, error: 'VIP_UPGRADE_REQUIRES_CURRENT_SUBSCRIPTION_CHANGE' };
  }
  const prior = await safeFirst(
    env,
    `SELECT * FROM vip_city_slots WHERE partner_id = ? AND city_slug = ? AND profession_id = ? LIMIT 1`,
    [partner.id, cityKey, profession]
  );
  if (prior.ok && prior.row && prior.row.status === 'active') {
    return { ok: true, active: true, tier: 'VIP_499' };
  }
  if (prior.ok && prior.row && prior.row.status === 'reserved' && prior.row.checkout_url) {
    return { ok: true, checkout_url: prior.row.checkout_url, resumed: true };
  }

  let slot = prior.ok ? prior.row : null;
  if (!slot) {
    const inserted = await safeRun(
      env,
      `INSERT INTO vip_city_slots
       (partner_id, city_slug, profession_id, status, previous_tier, previous_subscription_status)
       SELECT ?, ?, ?, 'reserved', ?, ?
       WHERE (SELECT COUNT(*) FROM vip_city_slots WHERE city_slug = ? AND status IN ('reserved', 'active')) < 3
       ON CONFLICT(partner_id, city_slug, profession_id) DO NOTHING`,
      [
        partner.id, cityKey, profession, asTrimmedString(partner.tier), asTrimmedString(partner.subscription_status),
        cityKey
      ]
    );
    if (!inserted.ok) return { ok: false, status: 503, error: 'VIP seat could not be reserved' };
    if (Number(inserted.result && inserted.result.meta && inserted.result.meta.changes) !== 1) {
      const waitlisted = await safeRun(
        env,
        `INSERT OR IGNORE INTO vip_waitlist (partner_id, city_slug, profession_id) VALUES (?, ?, ?)`,
        [partner.id, cityKey, profession]
      );
      if (!waitlisted.ok) return { ok: false, status: 503, error: 'VIP waitlist entry could not be stored' };
      return { ok: false, status: 409, error: 'VIP_SLOTS_FULL_ADDED_TO_WAITLIST' };
    }
    const found = await safeFirst(
      env,
      `SELECT * FROM vip_city_slots WHERE partner_id = ? AND city_slug = ? AND profession_id = ? LIMIT 1`,
      [partner.id, cityKey, profession]
    );
    slot = found.row;
  }

  const price = vipPriceForCountry(partner.country || 'CH');
  const form = new URLSearchParams({
    mode: 'subscription',
    customer_email: asTrimmedString(partner.email),
    client_reference_id: String(partner.id),
    success_url: 'https://rovgo.ch/partner/portal?vip=success',
    cancel_url: 'https://rovgo.ch/partner/portal?vip=cancelled',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': price.currency.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(Math.round(price.amount * 100)),
    'line_items[0][price_data][recurring][interval]': 'month',
    'line_items[0][price_data][product_data][name]': `ROVGO VIP ${price.amount} ${price.currency}`
  });
  const metadata = {
    rovgo_kind: 'vip_499',
    partner_id: String(partner.id),
    city_slug: cityKey,
    profession_id: profession,
    expected_amount_minor: String(Math.round(price.amount * 100)),
    expected_currency: price.currency,
    country: price.country
  };
  for (const [key, value] of Object.entries(metadata)) {
    form.set(`metadata[${key}]`, value);
    form.set(`subscription_data[metadata][${key}]`, value);
  }
  const checkout = await createStripeSession(env, form);
  if (!checkout.ok) {
    if (slot && slot.status === 'reserved') {
      const released = await safeRun(env, `DELETE FROM vip_city_slots WHERE id = ? AND status = 'reserved'`, [slot.id]);
      if (released.ok && Number(released.result && released.result.meta && released.result.meta.changes) === 1) {
        await promoteVipWaitlist(env, cityKey, profession);
      }
    }
    return checkout;
  }
  const saved = await safeRun(
    env,
    `UPDATE vip_city_slots SET stripe_session_id = ?, checkout_url = ?, updated_at = datetime('now') WHERE id = ? AND status = 'reserved'`,
    [checkout.id, checkout.url, slot.id]
  );
  if (!saved.ok || Number(saved.result && saved.result.meta && saved.result.meta.changes) !== 1) {
    const expired = await expireStripeSession(env, checkout.id);
    if (expired) {
      const released = await safeRun(env, `DELETE FROM vip_city_slots WHERE id = ? AND status = 'reserved'`, [slot.id]);
      if (released.ok && Number(released.result && released.result.meta && released.result.meta.changes) === 1) {
        await promoteVipWaitlist(env, cityKey, profession);
      }
    }
    return { ok: false, status: 503, error: 'VIP checkout reservation could not be saved' };
  }
  return { ok: true, checkout_url: checkout.url, stripe_session_id: checkout.id };
}

export async function completeVip499Invoice(env, invoice, eventId) {
  const metadata = invoice && invoice.parent && invoice.parent.subscription_details
    ? invoice.parent.subscription_details.metadata || {}
    : invoice && invoice.subscription_details && invoice.subscription_details.metadata || {};
  const partnerId = Number(metadata.partner_id);
  const expectedAmount = Number(metadata.expected_amount_minor || 49900);
  const expectedCurrency = asTrimmedString(metadata.expected_currency || 'CHF').toUpperCase();
  if (metadata.rovgo_kind !== 'vip_499' || !partnerId ||
      !Number.isInteger(expectedAmount) || Number(invoice.amount_paid) !== expectedAmount ||
      asTrimmedString(invoice.currency).toUpperCase() !== expectedCurrency ||
      asTrimmedString(invoice.status) !== 'paid') {
    return { ok: false, status: 400, error: 'VIP invoice does not match subscription' };
  }
  const slot = await safeFirst(
    env,
    `SELECT * FROM vip_city_slots WHERE partner_id = ? AND city_slug = ? AND profession_id = ? LIMIT 1`,
    [partnerId, asTrimmedString(metadata.city_slug), asTrimmedString(metadata.profession_id)]
  );
  if (!slot.ok || !slot.row) return { ok: false, status: 409, error: 'VIP seat reservation not found' };
  const activated = await safeRun(
    env,
    `UPDATE vip_city_slots SET status = 'active', stripe_subscription_id = ?, updated_at = datetime('now')
     WHERE id = ? AND status IN ('reserved', 'active')`,
    [asTrimmedString(invoice.subscription), slot.row.id]
  );
  if (!activated.ok || Number(activated.result && activated.result.meta && activated.result.meta.changes) !== 1) {
    return { ok: false, status: 409, error: 'VIP seat could not be activated' };
  }
  const partnerUpdated = await safeRun(
    env,
    `UPDATE partners SET tier = 'VIP_499', status = 'active', subscription_status = 'active', updated_at = datetime('now') WHERE id = ?`,
    [partnerId]
  );
  if (!partnerUpdated.ok) return { ok: false, status: 503, error: 'VIP partner status could not be updated' };
  const partner = await safeFirst(env, `SELECT email, stripe_customer_id FROM partners WHERE id = ? LIMIT 1`, [partnerId]);
  const subscriptionId = asTrimmedString(invoice.subscription);
  if (!partner.ok || !partner.row || !subscriptionId) {
    return { ok: false, status: 503, error: 'VIP subscription details could not be recorded' };
  }
  const subscriptionUpdate = await safeRun(
    env,
    `UPDATE subscriptions
     SET partner_id = ?, email = ?, stripe_customer_id = ?, tier = 'VIP_499',
         status = 'active', amount_chf = ?, currency = ?, source_platform = 'rovgo', updated_at = datetime('now')
     WHERE stripe_subscription_id = ?`,
    [partnerId, partner.row.email, partner.row.stripe_customer_id || '', expectedAmount / 100, expectedCurrency, subscriptionId]
  );
  if (!subscriptionUpdate.ok) return { ok: false, status: 503, error: 'VIP subscription could not be recorded' };
  if (Number(subscriptionUpdate.result && subscriptionUpdate.result.meta && subscriptionUpdate.result.meta.changes) === 0) {
    const subscriptionInsert = await safeRun(
      env,
      `INSERT OR IGNORE INTO subscriptions
       (partner_id, email, stripe_customer_id, stripe_subscription_id, tier, status, amount_chf, currency, source_platform)
       VALUES (?, ?, ?, ?, 'VIP_499', 'active', ?, ?, 'rovgo')`,
      [partnerId, partner.row.email, partner.row.stripe_customer_id || '', subscriptionId, expectedAmount / 100, expectedCurrency]
    );
    if (!subscriptionInsert.ok) return { ok: false, status: 503, error: 'VIP subscription could not be recorded' };
  }
  const recorded = await safeRun(
    env,
    `INSERT OR IGNORE INTO payments (stripe_event_id, stripe_session_id, partner_id, amount_chf, currency, tier, status, source_platform)
     VALUES (?, ?, ?, ?, ?, 'VIP_499', 'paid', 'rovgo')`,
    [eventId, asTrimmedString(invoice.id), partnerId, expectedAmount / 100, expectedCurrency]
  );
  return recorded.ok ? { ok: true, vip_activated: true, partner_id: partnerId } : { ok: false, status: 503, error: 'VIP payment could not be recorded' };
}

export async function expireVipCheckout(env, sessionId) {
  const slot = await safeFirst(
    env,
    `SELECT id, city_slug, profession_id FROM vip_city_slots WHERE stripe_session_id = ? AND status = 'reserved' LIMIT 1`,
    [asTrimmedString(sessionId)]
  );
  if (!slot.ok || !slot.row) return { ok: true, released: false };
  const released = await safeRun(
    env,
    `DELETE FROM vip_city_slots WHERE id = ? AND status = 'reserved'`,
    [slot.row.id]
  );
  const didRelease = Boolean(released.ok && Number(released.result && released.result.meta && released.result.meta.changes) > 0);
  if (didRelease) await promoteVipWaitlist(env, slot.row.city_slug);
  return { ok: Boolean(released.ok), released: didRelease };
}

async function promoteVipWaitlist(env, cityKey) {
  const waiting = await safeFirst(
    env,
    `SELECT w.id, w.partner_id, w.profession_id, p.tier, p.subscription_status
     FROM vip_waitlist w JOIN partners p ON p.id = w.partner_id
     WHERE w.city_slug = ?
     ORDER BY w.created_at ASC, w.id ASC LIMIT 1`,
    [cityKey]
  );
  if (!waiting.ok || !waiting.row) return false;
  const reserved = await safeRun(
    env,
    `INSERT INTO vip_city_slots
     (partner_id, city_slug, profession_id, status, previous_tier, previous_subscription_status)
     SELECT ?, ?, ?, 'reserved', ?, ?
     WHERE (SELECT COUNT(*) FROM vip_city_slots WHERE city_slug = ? AND status IN ('reserved', 'active')) < 3
     ON CONFLICT(partner_id, city_slug, profession_id) DO NOTHING`,
    [
      waiting.row.partner_id, cityKey, waiting.row.profession_id, waiting.row.tier || '',
      waiting.row.subscription_status || '', cityKey
    ]
  );
  if (!reserved.ok || Number(reserved.result && reserved.result.meta && reserved.result.meta.changes) !== 1) return false;
  await safeRun(env, `DELETE FROM vip_waitlist WHERE id = ?`, [waiting.row.id]);
  const partner = await safeFirst(env, `SELECT email, company_name FROM partners WHERE id = ? LIMIT 1`, [waiting.row.partner_id]);
  if (partner.ok && partner.row && isValidEmail(partner.row.email)) {
    await sendBrevoEmail(env, {
      sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
      to: [{ email: partner.row.email, name: partner.row.company_name || undefined }],
      replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
      subject: 'ROVGO · A VIP 499 city seat is available',
      textContent: 'A VIP 499 seat is reserved for your company. Sign in to the ROVGO Partner Portal and complete checkout to activate it.',
      htmlContent: '<p>A VIP 499 seat is reserved for your company. Sign in to the ROVGO Partner Portal and complete checkout to activate it.</p>'
    });
  }
  return true;
}

export async function releaseVip499Subscription(env, subscription) {
  const metadata = subscription && subscription.metadata || {};
  const subscriptionId = asTrimmedString(subscription && subscription.id);
  const partnerId = Number(metadata.partner_id);
  const cityKey = asTrimmedString(metadata.city_slug);
  const profession = asTrimmedString(metadata.profession_id);
  const slot = await safeFirst(
    env,
    `SELECT * FROM vip_city_slots
     WHERE (stripe_subscription_id = ? AND ? != '')
        OR (partner_id = ? AND city_slug = ? AND profession_id = ?)
     LIMIT 1`,
    [subscriptionId, subscriptionId, partnerId, cityKey, profession]
  );
  if (!slot.ok || !slot.row) return { ok: true, released: false };
  await safeRun(
    env,
    `UPDATE partners SET tier = ?, subscription_status = ?, updated_at = datetime('now') WHERE id = ?`,
    [slot.row.previous_tier || 'free', slot.row.previous_subscription_status || 'free', slot.row.partner_id]
  );
  if (subscriptionId) {
    await safeRun(
      env,
      `UPDATE subscriptions SET status = 'cancelled', updated_at = datetime('now') WHERE stripe_subscription_id = ?`,
      [subscriptionId]
    );
  }
  const removed = await safeRun(env, `DELETE FROM vip_city_slots WHERE id = ?`, [slot.row.id]);
  const didRelease = Boolean(removed.ok && Number(removed.result && removed.result.meta && removed.result.meta.changes) > 0);
  if (didRelease) await promoteVipWaitlist(env, slot.row.city_slug);
  return { ok: didRelease, released: didRelease };
}
