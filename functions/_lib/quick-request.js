import { classifyRequestText } from './classify.js';
import { persistAndNotify } from './intake.js';
import { safeFirst } from './db.js';
import { applySpamShield, validateSpamPhone } from './spam-shield.js';
import {
  asTrimmedString,
  isValidEmail,
  normalizeRecurrence,
  sanitizeLang,
  sanitizeLimited
} from './platform.js';

function honeypotFilled(body) {
  const traps = [body.website, body.company_website, body.hp, body.fax, body.homepage, body.honeypot];
  return traps.some((value) => asTrimmedString(value));
}

function consentGiven(body) {
  const value = body.consent ?? body.privacy_consent ?? body.accept_terms;
  if (value === true || value === 1) return true;
  const text = asTrimmedString(value).toLowerCase();
  if (!text) return true;
  return text === 'true' || text === '1' || text === 'yes' || text === 'on';
}

function splitContact(body) {
  const contact = sanitizeLimited(body.contact || body.phone_or_email, 254, '');
  let email = sanitizeLimited(body.customer_email || body.email, 254, '').toLowerCase();
  let phone = sanitizeLimited(body.customer_phone || body.phone, 32, '');
  if (contact) {
    if (contact.includes('@')) email = email || contact.toLowerCase();
    else phone = phone || contact;
  }
  return { email, phone };
}

export function validateQuickRequest(body = {}) {
  const errors = [];
  const description = sanitizeLimited(body.description || body.message || body.query || body.q || body.text, 2000, '');
  const { email, phone } = splitContact(body);
  const language = sanitizeLang(body.language || body.lang);
  const customer_name = sanitizeLimited(body.customer_name || body.name, 120, '')
    || (email ? email.split('@')[0].slice(0, 80) : 'Quick Request');

  if (description.length < 4) errors.push('description is required');
  if (!email && !phone) errors.push('phone or email is required');
  if (email && !isValidEmail(email)) errors.push('customer_email must be a valid email address');
  if (phone) {
    const phoneCheck = validateSpamPhone(phone);
    if (!phoneCheck.ok) errors.push('customer_phone is invalid');
  }
  if (!consentGiven(body)) errors.push('privacy consent is required');

  const classified = classifyRequestText(description, {
    sector: body.sector,
    city: body.city,
    postal_code: body.postal_code || body.plz
  });

  return {
    ok: errors.length === 0,
    errors,
    honeypot: honeypotFilled(body),
    classified,
    record: {
      form_type: 'anfrage',
      sector: classified.sector,
      sector_name: classified.sector_name,
      postal_code: classified.postal_code,
      city: classified.city,
      canton: classified.canton,
      country: sanitizeLimited(body.country, 8, 'CH').toUpperCase() || 'CH',
      customer_name,
      customer_email: email,
      customer_phone: phone,
      language,
      description,
      source: sanitizeLimited(body.source, 40, 'quick-request'),
      recurrence: normalizeRecurrence(body.recurrence || body.frequency),
      status: 'received'
    }
  };
}

export async function findDuplicateQuickRequest(env, record) {
  const email = asTrimmedString(record.customer_email).toLowerCase();
  const phone = asTrimmedString(record.customer_phone);
  const description = asTrimmedString(record.description);
  if (!description) return null;

  if (email) {
    const found = await safeFirst(
      env,
      `SELECT tracking_id FROM requests
       WHERE LOWER(customer_email) = LOWER(?)
         AND description = ?
         AND created_at >= datetime('now', '-10 minutes')
       ORDER BY id DESC LIMIT 1`,
      [email, description]
    );
    if (found.ok && found.row) return found.row;
  }

  if (phone) {
    const found = await safeFirst(
      env,
      `SELECT tracking_id FROM requests
       WHERE customer_phone = ?
         AND description = ?
         AND created_at >= datetime('now', '-10 minutes')
       ORDER BY id DESC LIMIT 1`,
      [phone, description]
    );
    if (found.ok && found.row) return found.row;
  }
  return null;
}

export async function submitQuickRequest(env, body, runtime = {}) {
  const validation = validateQuickRequest(body);
  if (validation.honeypot) {
    return {
      ok: true,
      status: 200,
      body: { ok: true, ignored: true }
    };
  }
  if (!validation.ok) {
    return { ok: false, status: 400, body: { ok: false, errors: validation.errors } };
  }

  const shielded = await applySpamShield(env, runtime.request, validation.record);
  if (!shielded.ok) {
    return {
      ok: false,
      status: shielded.status,
      retry_after: shielded.retry_after,
      body: {
        ok: false,
        errors: shielded.errors,
        retry_after: shielded.retry_after
      }
    };
  }

  const duplicate = await findDuplicateQuickRequest(env, validation.record);
  if (duplicate && duplicate.tracking_id) {
    return {
      ok: true,
      status: 200,
      body: {
        ok: true,
        duplicate: true,
        tracking_id: duplicate.tracking_id,
        tracking_url: `https://rovgo.ch/?track=${encodeURIComponent(duplicate.tracking_id)}`,
        status: 'received'
      }
    };
  }

  const created = await persistAndNotify(env, validation.record, runtime);
  if (created.ok === false) {
    return { ok: false, status: created.status || 403, body: { ok: false, error: created.error || 'Request cannot be processed' } };
  }
  return {
    ok: true,
    status: 200,
    body: {
      ok: true,
      tracking_id: created.tracking_id,
      tracking_url: created.tracking_url,
      status: created.status,
      stored: created.stored,
      sector: validation.record.sector,
      city: validation.record.city,
      postal_code: validation.record.postal_code,
      classification_fallback: Boolean(validation.classified.fallback),
      email_dispatched: created.email_dispatched
    }
  };
}
