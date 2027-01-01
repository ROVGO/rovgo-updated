import { classifyRequestText } from './classify.js';
import { persistAndNotify, validateIntake } from './intake.js';
import { applySpamShield, validateSpamPhone } from './spam-shield.js';
import {
  asTrimmedString,
  isValidEmail,
  normalizeRecurrence,
  sanitizeLang,
  sanitizeLimited
} from './platform.js';
import { normalizeMatchingMode } from './matching-config.js';
import { resolveProfession } from './professions.js';

function honeypotFilled(body) {
  const traps = [body.website, body.company_website, body.hp, body.fax, body.homepage, body.honeypot];
  return traps.some((value) => asTrimmedString(value));
}

export function validateInstantRequest(body = {}) {
  const description = sanitizeLimited(body.description || body.message || body.query || body.q, 4000, '');
  const classified = classifyRequestText(description, {
    sector: body.sector,
    city: body.city,
    postal_code: body.postal_code || body.plz
  });

  const customer_name = sanitizeLimited(body.customer_name || body.name, 120, '');
  const customer_email = sanitizeLimited(body.customer_email || body.email, 254, '').toLowerCase();
  const customer_phone = sanitizeLimited(body.customer_phone || body.phone, 32, '');
  const errors = [];

  if (!customer_name || customer_name.length < 2) errors.push('customer_name is required');
  if (!customer_email && !customer_phone) errors.push('customer_email or customer_phone is required');
  if (customer_email && !isValidEmail(customer_email)) errors.push('customer_email must be a valid email address');
  if (customer_phone) {
    const phoneCheck = validateSpamPhone(customer_phone);
    if (!phoneCheck.ok) errors.push('customer_phone is invalid');
  }
  if (description.length < 8) errors.push('description is required');

  const sector = sanitizeLimited(body.sector, 80, '') || classified.sector;
  const city = sanitizeLimited(body.city, 80, '') || classified.city;
  const postal_code = sanitizeLimited(body.postal_code || body.plz, 16, '') || classified.postal_code;

  if (customer_phone) {
    const intake = validateIntake({
      ...body,
      sector: sector || 'ROVGO',
      city: city || postal_code || 'Switzerland',
      postal_code,
      customer_name,
      customer_email: customer_email || 'phone-only@rovgo.invalid',
      customer_phone,
      description
    }, {
      source: body.source || 'instant-request',
      requireSector: false,
      requireLocation: false,
      requireDescription: true
    });
    for (const item of intake.errors) {
      if (!customer_email && item.includes('customer_email')) continue;
      errors.push(item);
    }
  }

  const mergedErrors = [...new Set(errors)];

  return {
    ok: mergedErrors.length === 0,
    errors: mergedErrors,
    honeypot: honeypotFilled(body),
    classified,
    record: {
      form_type: 'anfrage',
      sector: sector || 'ROVGO',
      sector_name: classified.sector_name,
      city: city || 'Switzerland',
      postal_code,
      canton: classified.canton,
      country: sanitizeLimited(body.country, 8, 'CH').toUpperCase() || 'CH',
      customer_name,
      customer_email,
      customer_phone,
      language: sanitizeLang(body.language || body.lang),
      description,
      source: sanitizeLimited(body.source, 40, 'instant-request'),
      recurrence: normalizeRecurrence(body.recurrence || body.frequency),
      matching_mode: (body.matching_mode || body.mode || body.flow)
        ? normalizeMatchingMode(body.matching_mode || body.mode || body.flow)
        : 'sofortauftrag',
      profession: (resolveProfession(body.profession || body.beruf) || {}).id || '',
      remote_service: (body.remote_service || body.remote) ? 1 : 0,
      status: 'received'
    }
  };
}

export async function submitInstantRequest(env, body, runtime = {}) {
  const validation = validateInstantRequest(body || {});
  if (validation.honeypot) {
    return { ok: true, status: 200, body: { ok: true, ignored: true } };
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
      body: { ok: false, errors: shielded.errors, retry_after: shielded.retry_after }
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
      order_tracking_id: created.tracking_id,
      tracking_url: created.tracking_url,
      status: created.status,
      confirmation: 'received',
      stored: created.stored,
      sector: validation.record.sector,
      city: validation.record.city,
      postal_code: validation.record.postal_code,
      email_dispatched: created.email_dispatched,
      recurrence: created.recurrence || validation.record.recurrence || 'once'
    }
  };
}
