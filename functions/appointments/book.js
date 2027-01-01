import { loadAppointmentByToken } from '../_lib/appointments.js';
import { renderAppointmentBookPage } from '../_lib/appointment-book-page.js';
import { loadRequestRepeatFields } from '../_lib/db.js';
import { privateHtml } from '../_lib/private-response.js';

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = url.searchParams.get('token') || '';
  const slot = url.searchParams.get('slot');
  if (!token) {
    return privateHtml(renderAppointmentBookPage({ error: 'Buchungslink fehlt.' }), 400);
  }
  const loaded = await loadAppointmentByToken(context.env, token);
  if (!loaded.ok) {
    return privateHtml(renderAppointmentBookPage({ token, error: loaded.error }), loaded.status || 404);
  }
  const repeat = await loadRequestRepeatFields(context.env, loaded.appointment.order_tracking_id);
  return privateHtml(renderAppointmentBookPage({
    token,
    slot,
    appointment: loaded.appointment,
    repeat
  }));
}

export async function onRequestPost() {
  return privateHtml(renderAppointmentBookPage({
    error: 'Bitte bestätigen Sie den Termin über das Formular.'
  }), 405);
}
