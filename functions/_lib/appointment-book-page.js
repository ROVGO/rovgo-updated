import { escapeHtml, renderRepeatRequestCta } from './private-response.js';
import { parseProposedSlots } from './appointments.js';

function formatSlot(iso) {
  try {
    return new Date(iso).toLocaleString('de-CH', { timeZone: 'Europe/Zurich' });
  } catch {
    return iso;
  }
}

export function renderAppointmentBookPage({ token, slot, appointment, error, repeat }) {
  const slots = appointment ? parseProposedSlots(appointment) : [];
  const selected = Number.isInteger(Number(slot)) ? Number(slot) : null;
  const rows = slots.map((iso, index) => {
    const checked = selected === index ? ' checked' : '';
    return `<label style="display:block;margin:10px 0;">
      <input type="radio" name="slot" value="${index}"${checked} required>
      ${escapeHtml(formatSlot(iso))}
    </label>`;
  }).join('');

  const status = appointment ? appointment.status : '';
  const showRepeat = !error && (status === 'confirmed' || status === 'completed');
  const repeatCta = showRepeat ? renderRepeatRequestCta(repeat || {}) : '';
  const body = error
    ? `<p>${escapeHtml(error)}</p>`
    : status === 'confirmed'
      ? `<p>Dieser Termin ist bereits bestätigt: ${escapeHtml(formatSlot(appointment.confirmed_slot || ''))}</p>${repeatCta}`
      : status === 'completed'
        ? `<p>Dieser Auftrag ist abgeschlossen.</p>${repeatCta}`
      : `<form method="POST" action="/api/v1/appointments/confirm">
          <input type="hidden" name="token" value="${escapeHtml(token || '')}">
          <p>Bitte wählen Sie einen der vorgeschlagenen Termine. Die Buchung erfolgt erst nach dem Absenden.</p>
          ${rows}
          <p><button type="submit">Termin bestätigen</button></p>
        </form>`;

  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>ROVGO · Termin buchen</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; background: #f7f7f7; color: #1a1a1a; margin: 0; }
    main { max-width: 640px; margin: 48px auto; background: #fff; padding: 28px; border-top: 6px solid #D52B1E; }
    button { background: #D52B1E; color: #fff; border: 0; border-radius: 8px; min-height: 44px; padding: 0 16px; font-weight: 800; cursor: pointer; }
  </style>
</head>
<body>
  <main>
    <p>ROVGO.CH · 3427 Utzenstorf, Bern</p>
    <h1>Termin buchen</h1>
    ${body}
  </main>
</body>
</html>`;
}
