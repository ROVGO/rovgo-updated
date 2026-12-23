import { listPartnerAppointments, proposeAppointment } from '../../../_lib/appointments.js';
import { authenticatePartnerRequest } from '../../../_lib/partner-auth.js';
import { readJsonBody } from '../../../_lib/platform.js';
import { privateJson, privateOptions } from '../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestGet(context) {
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);
  const listed = await listPartnerAppointments(context.env, auth.partner);
  return privateJson({ ok: true, appointments: listed.appointments });
}

export async function onRequestPost(context) {
  const auth = await authenticatePartnerRequest(context.env, context.request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);
  const body = await readJsonBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid JSON' }, 400);
  const result = await proposeAppointment(context.env, auth.partner, body);
  if (!result.ok) return privateJson({ ok: false, error: result.error }, result.status || 400);
  return privateJson({ ok: true, appointment: result.appointment }, 201);
}
