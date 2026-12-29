import { insertRequest } from './db.js';
import { DEFAULT_MATCHING_MODE, normalizeMatchingMode } from './matching-config.js';
import { resolveProfession } from './professions.js';
import { dispatchRequestEmails } from './brevo.js';
import { isIdentityBanned } from './bans.js';
import { validateSpamPhone } from './spam-shield.js';
import {
  asTrimmedString,
  isValidEmail,
  resolveSector,
  normalizeRecurrence,
  sanitizeLang,
  sanitizeLimited,
  trackingUrl
} from './platform.js';

const FORM_TYPES = new Set(['anfrage', 'herzensprojekt', 'partner_anmeldung']);

export function normalizeFormType(value) {
  const raw = asTrimmedString(value).toLowerCase().replace(/[\s-]+/g, '_');
  if (raw === 'anfrage_senden' || raw === 'request' || raw === 'booking') return 'anfrage';
  if (raw === 'herzensprojekt' || raw === 'heart' || raw === 'family') return 'herzensprojekt';
  if (raw === 'partner' || raw === 'partner_anmeldung' || raw === 'partneranmeldung') return 'partner_anmeldung';
  return FORM_TYPES.has(raw) ? raw : 'anfrage';
}

export function validateIntake(body, options = {}) {
  const errors = [];
  const requireLocation = options.requireLocation !== false;
  const requireDescription = options.requireDescription !== false;

  const sectorRaw = sanitizeLimited(body.sector, 80, '');
  const sector = sectorRaw ? resolveSector(sectorRaw) : null;
  const postal_code = sanitizeLimited(body.postal_code || body.plz || body.zip, 16, '');
  const city = sanitizeLimited(body.city || body.ort, 80, '');
  const country = sanitizeLimited(body.country, 8, 'CH').toUpperCase() || 'CH';
  const customer_name = sanitizeLimited(
    body.customer_name || body.name || body.contact_name,
    120,
    ''
  );
  const customer_email = sanitizeLimited(
    body.customer_email || body.email,
    254,
    ''
  ).toLowerCase();
  const customer_phone = sanitizeLimited(
    body.customer_phone || body.phone,
    32,
    ''
  );
  const description = sanitizeLimited(
    body.description || body.message || body.query || body.q,
    4000,
    ''
  );
  const language = sanitizeLang(body.language || body.lang);
  const form_type = normalizeFormType(body.form_type || body.type);
  const agent_name = sanitizeLimited(body.agent_name, 80, '');
  const company_name = sanitizeLimited(body.company_name || body.company, 160, '');
  const recurrence = normalizeRecurrence(body.recurrence || body.frequency || body.wiederholung);
  const matching_mode = form_type === 'anfrage'
    ? normalizeMatchingMode(body.matching_mode || body.mode || body.flow)
    : '';
  const professionResolved = resolveProfession(body.profession || body.beruf);
  const profession = professionResolved ? professionResolved.id : '';
  const remoteRaw = body.remote_service ?? body.remote ?? body.remoteService;
  const remote_service = remoteRaw === true || remoteRaw === 1 || remoteRaw === '1' || remoteRaw === 'true'
    || String(body.source || '').toLowerCase().includes('remote')
    ? 1
    : 0;

  if (!customer_name || customer_name.length < 2) errors.push('customer_name is required');
  if (!isValidEmail(customer_email)) errors.push('customer_email must be a valid email address');
  if (customer_phone) {
    const phoneCheck = validateSpamPhone(customer_phone);
    if (!phoneCheck.ok) errors.push('customer_phone is invalid');
  }
  if (requireDescription && description.length < 8) errors.push('description is required');
  if (options.requireSector !== false && !sector) errors.push('sector is required');
  if (requireLocation && !postal_code && !city) errors.push('postal_code or city is required');
  if (form_type === 'partner_anmeldung' && !company_name) errors.push('company_name is required for partner registration');

  return {
    ok: errors.length === 0,
    errors,
    record: {
      form_type,
      sector: sector ? sector.key : sectorRaw,
      sector_name: sector ? sector.name : sectorRaw,
      postal_code,
      city,
      country,
      customer_name,
      customer_email,
      customer_phone,
      language,
      description,
      source: sanitizeLimited(body.source, 40, options.source || 'web'),
      agent_name,
      company_name,
      recurrence,
      matching_mode: form_type === 'anfrage' ? (matching_mode || DEFAULT_MATCHING_MODE) : '',
      profession,
      remote_service,
      status: 'received'
    }
  };
}

export async function persistAndNotify(env, record, runtime = {}) {
  if (record && record.form_type === 'anfrage' && !record.matching_mode) {
    record = { ...record, matching_mode: DEFAULT_MATCHING_MODE };
  }
  if (await isIdentityBanned(env, { email: record.customer_email, phone: record.customer_phone })) {
    return {
      ok: false,
      status: 403,
      error: 'Request cannot be processed',
      tracking_id: '',
      stored: false,
      email_dispatched: false
    };
  }
  const stored = await insertRequest(env, record);
  const tracking_id = stored.tracking_id;
  const fullRecord = { ...record, tracking_id };
  let mail = {
    email_dispatched: false,
    customer_email_sent: false,
    admin_email_sent: false,
    brevo_configured: Boolean(env && env.BREVO_API_KEY)
  };

  try {
    mail = await dispatchRequestEmails(env, fullRecord);
  } catch {
    mail.email_dispatched = false;
  }

  const matchTask = (async () => {
    try {
      const matching = await import('./matching.js');
      await matching.maybeAutoMatch(env, fullRecord, runtime);
    } catch {
      // Geo-matching must never fail request intake.
    }
    try {
      const outreach = await import('./outreach.js');
      const loaded = await import('./db.js').then((db) => db.safeFirst(
        env,
        `SELECT * FROM requests WHERE tracking_id = ? LIMIT 1`,
        [tracking_id]
      ));
      if (loaded && loaded.row && !loaded.row.matching_mode) {
        await outreach.routeOutreachForRequest(env, loaded.row);
      }
    } catch {
      // Outreach routing must never fail request intake.
    }
  })();
  if (runtime && typeof runtime.waitUntil === 'function') {
    runtime.waitUntil(matchTask);
  } else {
    await matchTask;
  }

  return {
    ok: true,
    tracking_id,
    tracking_url: trackingUrl(tracking_id),
    status: record.status || 'received',
    stored: stored.stored,
    db_ready: stored.db_ready,
    email_dispatched: mail.email_dispatched,
    customer_email_sent: mail.customer_email_sent,
    admin_email_sent: mail.admin_email_sent,
    recurrence: record.recurrence || 'once'
  };
}
