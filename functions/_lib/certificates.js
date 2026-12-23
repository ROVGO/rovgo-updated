import { randomToken } from './crypto.js';
import { loadRequestRepeatFields, safeFirst, safeRun } from './db.js';
import { asTrimmedString, buildRepeatRequestUrl, sanitizeLang, sanitizeLimited } from './platform.js';
import { escapeHtml, renderRepeatRequestCta } from './private-response.js';

export function makeVerificationCode() {
  return `ROV-LN-${randomToken(6).toUpperCase()}`;
}

export async function createWorkCertificate(env, partner, body) {
  const trackingId = sanitizeLimited(body.order_tracking_id || body.auftragsnummer, 32, '');
  const customerName = sanitizeLimited(body.customer_name, 120, '');
  const description = sanitizeLimited(body.service_description || body.description, 2000, '');
  const completionDate = sanitizeLimited(body.completion_date, 32, new Date().toISOString().slice(0, 10));
  const warranty = Number(body.warranty_months);
  const warrantyMonths = Number.isInteger(warranty) && warranty > 0 && warranty <= 120 ? warranty : 24;

  if (!trackingId) return { ok: false, status: 400, error: 'Auftragsnummer is required' };
  if (!customerName) return { ok: false, status: 400, error: 'customer_name is required' };
  if (!description) return { ok: false, status: 400, error: 'service_description is required' };

  const request = await safeFirst(
    env,
    `SELECT tracking_id, customer_name FROM requests WHERE tracking_id = ? LIMIT 1`,
    [trackingId]
  );
  if (!request.ok || !request.row) {
    return { ok: false, status: 404, error: 'Auftragsnummer not found' };
  }

  const code = makeVerificationCode();
  const inserted = await safeRun(
    env,
    `INSERT INTO work_certificates (
      verification_code, order_tracking_id, partner_id, partner_slug, partner_email,
      company_name, customer_name, service_description, completion_date, warranty_months
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      code,
      trackingId,
      partner.id,
      partner.slug,
      partner.email,
      partner.company_name,
      customerName,
      description,
      completionDate,
      warrantyMonths
    ]
  );
  if (!inserted.ok) return { ok: false, status: 500, error: 'Certificate could not be stored' };

  const row = await safeFirst(
    env,
    `SELECT * FROM work_certificates WHERE verification_code = ? LIMIT 1`,
    [code]
  );
  return { ok: true, status: 201, certificate: row.row };
}

export async function loadCertificateByCode(env, code) {
  const verification = asTrimmedString(code).toUpperCase();
  if (!/^ROV-LN-[A-F0-9]+$/.test(verification)) {
    return { ok: false, status: 400, error: 'Invalid verification code' };
  }
  const found = await safeFirst(
    env,
    `SELECT verification_code, order_tracking_id, company_name, customer_name, service_description,
            completion_date, warranty_months, created_at, partner_slug
     FROM work_certificates WHERE verification_code = ? LIMIT 1`,
    [verification]
  );
  if (!found.ok || !found.row) return { ok: false, status: 404, error: 'Certificate not found' };
  const repeat = await loadRequestRepeatFields(env, found.row.order_tracking_id);
  return {
    ok: true,
    certificate: found.row,
    repeat_request_url: buildRepeatRequestUrl(repeat),
    repeat
  };
}

export function renderCertificateHtml(certificate, repeat = {}) {
  const warranty = Number(certificate.warranty_months) || 24;
  const lang = sanitizeLang(repeat.lang || certificate.lang || 'de');
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Leistungsnachweis ${escapeHtml(certificate.verification_code)}</title>
  <style>
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #111111; background: #f6f6f4; }
    main { max-width: 800px; margin: 32px auto; background: #fff; padding: 32px; border-top: 6px solid #E05A50; }
    h1 { color: #111111; margin-top: 0; }
    .brand { color: #E05A50; font-weight: 900; }
    .muted { color: #646c73; }
    @media print {
      body { background: #fff; }
      main { margin: 0; }
      .no-print { display: none; }
      @page { size: A4; margin: 16mm; }
    }
  </style>
</head>
<body>
  <main>
    <p class="brand">ROVGO.</p>
    <h1>Leistungsnachweis</h1>
    <p class="muted">Digitaler Arbeitsabschluss und Garantiebeleg nach Schweizer Obligationenrecht.</p>
    <p><strong>Verifizierungscode:</strong> ${escapeHtml(certificate.verification_code)}</p>
    <p><strong>Auftragsnummer:</strong> ${escapeHtml(certificate.order_tracking_id)}</p>
    <p><strong>Unternehmen:</strong> ${escapeHtml(certificate.company_name)}</p>
    <p><strong>Kunde:</strong> ${escapeHtml(certificate.customer_name)}</p>
    <p><strong>Leistung:</strong><br>${escapeHtml(certificate.service_description)}</p>
    <p><strong>Abschlussdatum:</strong> ${escapeHtml(certificate.completion_date)}</p>
    <p><strong>Garantie:</strong> ${escapeHtml(String(warranty))} Monate (Schweizer OR, Standard 24 Monate)</p>
    <p class="muted">Dieser Beleg kann mit dem Verifizierungscode auf rovgo.ch geprüft werden.</p>
    <p class="no-print"><button onclick="window.print()">Drucken / PDF</button></p>
    ${renderRepeatRequestCta({
      sector: repeat.sector || certificate.sector,
      city: repeat.city || certificate.city,
      lang
    })}
  </main>
</body>
</html>`;
}
