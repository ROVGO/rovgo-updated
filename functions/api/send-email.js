import { normalizeFormType, persistAndNotify, validateIntake } from '../_lib/intake.js';
import { ensureSchemaForEnv } from '../_lib/db.js';
import { startLeadOtp } from '../_lib/paid-leads.js';
import {
  jsonResponse,
  optionsResponse,
  readJsonBody
} from '../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet() {
  return jsonResponse({
    ok: true,
    endpoint: 'https://rovgo.ch/api/send-email',
    methods: ['GET', 'POST', 'OPTIONS'],
    form_types: [
      { id: 'anfrage', label: 'Anfrage senden' },
      { id: 'herzensprojekt', label: 'ROVGO Herzensprojekt' },
      { id: 'partner_anmeldung', label: 'Partner-Anmeldung' }
    ],
    required_fields: ['customer_name', 'customer_email', 'city', 'sector'],
    notes: [
      'description is required for anfrage and herzensprojekt.',
      'company_name is required for partner_anmeldung.',
      'anfrage requests send an email OTP and are not persisted or matched until the customer verifies it.',
      'Verified leads keep customer identity encrypted and expose contacts only after paid unlock.',
      'Confirmation mail goes to the customer; an alert goes to info@rovgo.ch when BREVO_API_KEY is configured.'
    ]
  });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON or form body' }, 400);
  }

  const formType = normalizeFormType(body.form_type || body.type || 'anfrage');
  if (formType === 'anfrage') {
    const result = await startLeadOtp(context.env, body, { request: context.request });
    return jsonResponse(result, Number.isInteger(result.status) ? result.status : 200);
  }
  const validation = validateIntake(body, {
    source: 'send-email',
    requireSector: false,
    requireLocation: false,
    requireDescription: formType !== 'partner_anmeldung' && formType !== 'partner'
  });

  if (!validation.ok) {
    return jsonResponse({ ok: false, errors: validation.errors }, 400);
  }

  await ensureSchemaForEnv(context.env);
  const created = await persistAndNotify(context.env, validation.record, {
    waitUntil: typeof context.waitUntil === 'function' ? context.waitUntil.bind(context) : undefined
  });
  if (created.ok === false) {
    return jsonResponse({ ok: false, error: created.error || 'Request cannot be processed' }, created.status || 403);
  }
  return jsonResponse({
    ok: true,
    tracking_id: created.tracking_id,
    tracking_url: created.tracking_url,
    status: created.status,
    form_type: validation.record.form_type,
    email_dispatched: created.email_dispatched,
    stored: created.stored,
    recurrence: created.recurrence || validation.record.recurrence || 'once'
  });
}
