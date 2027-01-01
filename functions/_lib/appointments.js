import { sendBrevoEmail, escapeHtml } from './brevo.js';
import { randomToken, sha256Hex } from './crypto.js';
import { ensureSchemaForEnv, hasDb, safeAll, safeFirst, safeRun } from './db.js';
import { CONTACT_EMAIL, SITE_ORIGIN, asTrimmedString, isValidEmail, sanitizeLimited } from './platform.js';

const SLOT_COUNT = 3;

function parseSlots(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function normalizeIsoSlot(value) {
  const raw = asTrimmedString(value);
  if (!raw) return '';
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return '';
  return new Date(parsed).toISOString();
}

export function parseProposedSlots(row) {
  return parseSlots(row && row.proposed_slots_json).map(normalizeIsoSlot).filter(Boolean);
}

function bookingUrl(token, slot) {
  const base = `${SITE_ORIGIN}/appointments/book?token=${encodeURIComponent(token)}`;
  return slot == null ? base : `${base}&slot=${encodeURIComponent(String(slot))}`;
}

function appointmentSummary(row, extras = {}) {
  return {
    id: Number(row.id),
    order_tracking_id: row.order_tracking_id,
    partner_id: Number(row.partner_id),
    customer_name: row.customer_name || '',
    customer_email: row.customer_email || '',
    customer_phone: row.customer_phone || '',
    customer_address: row.customer_address || '',
    proposed_slots: parseProposedSlots(row),
    confirmed_slot: row.confirmed_slot || '',
    status: row.status,
    reminder_24h_sent_at: row.reminder_24h_sent_at || null,
    reminder_12h_sent_at: row.reminder_12h_sent_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    ...extras
  };
}

async function sendAppointmentEmail(env, { to, name, subject, text, html }) {
  if (!isValidEmail(to)) return { ok: false, skipped: true };
  return sendBrevoEmail(env, {
    sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
    to: [{ email: to, name: name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject,
    htmlContent: html,
    textContent: text
  });
}

function formatSlot(iso) {
  try {
    return new Date(iso).toLocaleString('de-CH', { timeZone: 'Europe/Zurich' });
  } catch {
    return iso;
  }
}

export async function proposeAppointment(env, partner, body) {
  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available' };

  const trackingId = sanitizeLimited(body.order_tracking_id || body.tracking_id, 32, '');
  const slotsRaw = Array.isArray(body.slots) ? body.slots : [body.slot0, body.slot1, body.slot2];
  const slots = slotsRaw.map(normalizeIsoSlot).filter(Boolean);
  const address = sanitizeLimited(body.customer_address || body.address || body.notes, 240, '');

  if (!trackingId) return { ok: false, status: 400, error: 'order_tracking_id is required' };
  if (slots.length !== SLOT_COUNT) {
    return { ok: false, status: 400, error: 'Exactly 3 valid ISO-8601 slots are required' };
  }

  const request = await safeFirst(
    env,
    `SELECT * FROM requests WHERE tracking_id = ? LIMIT 1`,
    [trackingId]
  );
  if (!request.ok || !request.row) {
    return { ok: false, status: 404, error: 'Auftragsnummer not found' };
  }

  const rawToken = randomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const inserted = await safeRun(
    env,
    `INSERT INTO appointments (
      order_tracking_id, partner_id, partner_email, customer_name, customer_email, customer_phone,
      customer_address, proposed_slots_json, status, booking_token_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'proposed', ?)`,
    [
      trackingId,
      partner.id,
      partner.email || '',
      request.row.customer_name || '',
      request.row.customer_email || '',
      request.row.customer_phone || '',
      address,
      JSON.stringify(slots),
      tokenHash
    ]
  );
  if (!inserted.ok) return { ok: false, status: 500, error: 'Appointment could not be stored' };

  const stored = await safeFirst(
    env,
    `SELECT * FROM appointments WHERE booking_token_hash = ? LIMIT 1`,
    [tokenHash]
  );
  const links = slots.map((slot, index) => ({
    slot: index,
    datetime: slot,
    label: formatSlot(slot),
    url: bookingUrl(rawToken, index)
  }));

  const customerName = request.row.customer_name || 'Kunde';
  const text = [
    `Guten Tag ${customerName},`,
    '',
    `Ihr ROVGO Partner ${partner.company_name || ''} schlägt drei Termine für Auftrag ${trackingId} vor.`,
    'Bitte wählen Sie einen Termin mit einem Klick. Die Buchung erfolgt erst nach Ihrer Bestätigung:',
    '',
    ...links.map((item) => `${item.label}: ${item.url}`),
    '',
    `Übersicht: ${bookingUrl(rawToken)}`,
    address ? `Adresse / Hinweise: ${address}` : '',
    '',
    'Freundliche Grüsse',
    'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
  ].filter(Boolean).join('\n');
  const html = `<!DOCTYPE html>
<html lang="de"><body style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#1a1a1a;">
  <p>Guten Tag ${escapeHtml(customerName)},</p>
  <p>Ihr ROVGO Partner <strong>${escapeHtml(partner.company_name || '')}</strong> schlägt drei Termine für Auftrag <strong>${escapeHtml(trackingId)}</strong> vor.</p>
  <p>Bitte wählen Sie einen Termin. Die Buchung erfolgt erst nach Ihrer Bestätigung.</p>
  ${links.map((item) => `<p><a href="${escapeHtml(item.url)}">${escapeHtml(item.label)}</a></p>`).join('')}
  <p><a href="${escapeHtml(bookingUrl(rawToken))}">Alle Termine anzeigen</a></p>
  ${address ? `<p>Adresse / Hinweise: ${escapeHtml(address)}</p>` : ''}
  <p>Freundliche Grüsse<br>ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland</p>
</body></html>`;

  try {
    await sendAppointmentEmail(env, {
      to: request.row.customer_email,
      name: customerName,
      subject: `ROVGO.CH · Terminvorschläge für Auftrag ${trackingId}`,
      text,
      html
    });
  } catch {
    // Proposal stays stored even if mail is delayed.
  }

  return {
    ok: true,
    status: 201,
    appointment: appointmentSummary(stored.row || {}, { booking_links: links.map((item) => item.url) })
  };
}

export async function listPartnerAppointments(env, partner) {
  await ensureSchemaForEnv(env);
  const listed = await safeAll(
    env,
    `SELECT * FROM appointments WHERE partner_id = ? ORDER BY id DESC LIMIT 50`,
    [partner.id]
  );
  return {
    ok: true,
    appointments: (listed.rows || []).map((row) => appointmentSummary(row))
  };
}

export async function loadAppointmentByToken(env, rawToken) {
  const token = asTrimmedString(rawToken);
  if (!token || token.length < 16) return { ok: false, status: 400, error: 'Invalid booking token' };
  await ensureSchemaForEnv(env);
  const hash = await sha256Hex(token);
  const found = await safeFirst(
    env,
    `SELECT * FROM appointments WHERE booking_token_hash = ? LIMIT 1`,
    [hash]
  );
  if (!found.ok || !found.row) return { ok: false, status: 404, error: 'Appointment not found' };
  return { ok: true, appointment: found.row, tokenHash: hash };
}

export async function confirmAppointment(env, body) {
  const loaded = await loadAppointmentByToken(env, body && body.token);
  if (!loaded.ok) return loaded;
  const appointment = loaded.appointment;
  const slots = parseProposedSlots(appointment);
  const rawSlot = body ? body.slot : undefined;
  if (rawSlot === '' || rawSlot == null || rawSlot === false) {
    return { ok: false, status: 400, error: 'Invalid slot' };
  }
  const slotIndex = Number(rawSlot);
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= slots.length) {
    return { ok: false, status: 400, error: 'Invalid slot' };
  }
  if (appointment.status === 'confirmed') {
    return { ok: false, status: 409, error: 'Appointment already confirmed' };
  }
  if (appointment.status !== 'proposed') {
    return { ok: false, status: 409, error: 'Appointment is no longer available' };
  }

  const confirmedSlot = slots[slotIndex];
  const updated = await safeRun(
    env,
    `UPDATE appointments
     SET status = 'confirmed', confirmed_slot = ?, updated_at = datetime('now')
     WHERE id = ? AND status = 'proposed' AND booking_token_hash = ?`,
    [confirmedSlot, appointment.id, loaded.tokenHash]
  );
  const changes = updated.ok && updated.result && updated.result.meta
    ? Number(updated.result.meta.changes || 0)
    : 0;
  if (changes < 1) return { ok: false, status: 409, error: 'Appointment already confirmed' };

  const partner = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [appointment.partner_id]);
  const when = formatSlot(confirmedSlot);
  const details = [
    `Auftrag: ${appointment.order_tracking_id}`,
    `Termin: ${when}`,
    appointment.customer_address ? `Adresse: ${appointment.customer_address}` : '',
    appointment.customer_phone ? `Telefon: ${appointment.customer_phone}` : ''
  ].filter(Boolean);

  const customerText = [
    `Guten Tag ${appointment.customer_name || ''},`,
    '',
    'Ihr Termin ist bestätigt.',
    ...details,
    '',
    'Freundliche Grüsse',
    'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
  ].join('\n');
  const partnerText = [
    `Guten Tag ${partner.row && (partner.row.contact_name || partner.row.company_name) || 'Partner'},`,
    '',
    'Der Kunde hat einen Termin bestätigt.',
    ...details,
    appointment.customer_name ? `Kunde: ${appointment.customer_name}` : '',
    appointment.customer_email ? `E-Mail: ${appointment.customer_email}` : '',
    '',
    'Freundliche Grüsse',
    'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
  ].filter(Boolean).join('\n');

  try {
    await sendAppointmentEmail(env, {
      to: appointment.customer_email,
      name: appointment.customer_name,
      subject: `ROVGO.CH · Termin bestätigt · ${appointment.order_tracking_id}`,
      text: customerText,
      html: `<p>${escapeHtml(customerText).replace(/\n/g, '<br>')}</p>`
    });
    if (partner.row) {
      await sendAppointmentEmail(env, {
        to: partner.row.email,
        name: partner.row.company_name,
        subject: `ROVGO.CH · Termin bestätigt · ${appointment.order_tracking_id}`,
        text: partnerText,
        html: `<p>${escapeHtml(partnerText).replace(/\n/g, '<br>')}</p>`
      });
    }
  } catch {
    // Confirmation remains valid if mail is delayed.
  }

  return {
    ok: true,
    status: 200,
    appointment: appointmentSummary({
      ...appointment,
      status: 'confirmed',
      confirmed_slot: confirmedSlot
    })
  };
}
