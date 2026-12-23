import { confirmAppointment } from '../../../_lib/appointments.js';
import { loadRequestRepeatFields } from '../../../_lib/db.js';
import { buildRepeatRequestUrl, readJsonBody } from '../../../_lib/platform.js';
import { escapeHtml, privateHtml, privateJson, privateOptions, renderRepeatRequestCta } from '../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestGet() {
  return privateJson({ ok: false, error: 'Use POST to confirm an appointment' }, 405);
}

async function readConfirmBody(request) {
  const contentType = String(request.headers.get('Content-Type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    return readJsonBody(request);
  }
  try {
    const form = await request.formData();
    return {
      token: form.get('token'),
      slot: form.get('slot')
    };
  } catch {
    return null;
  }
}

export async function onRequestPost(context) {
  const body = await readConfirmBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid body' }, 400);
  const result = await confirmAppointment(context.env, {
    token: body.token,
    slot: body.slot
  });
  const accept = String(context.request.headers.get('Accept') || '');
  const wantsHtml = accept.includes('text/html') || String(context.request.headers.get('Content-Type') || '').includes('application/x-www-form-urlencoded');
  if (!result.ok) {
    if (wantsHtml) {
      return privateHtml(`<!DOCTYPE html><html lang="de"><body><p>${escapeHtml(result.error || 'Fehler')}</p></body></html>`, result.status || 400);
    }
    return privateJson({ ok: false, error: result.error }, result.status || 400);
  }
  const repeat = await loadRequestRepeatFields(context.env, result.appointment.order_tracking_id);
  if (wantsHtml) {
    return privateHtml(`<!DOCTYPE html><html lang="de"><body><h1>Termin bestätigt</h1><p>Auftrag ${escapeHtml(result.appointment.order_tracking_id)}</p>${renderRepeatRequestCta(repeat)}</body></html>`);
  }
  return privateJson({
    ok: true,
    appointment: result.appointment,
    repeat_request_url: buildRepeatRequestUrl(repeat)
  });
}
