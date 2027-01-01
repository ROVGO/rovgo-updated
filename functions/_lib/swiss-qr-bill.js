import { formatIban, isValidSwissIban, normalizeIban } from './iban.js';
import { asTrimmedString, sanitizeLimited } from './platform.js';
import { escapeHtml } from './private-response.js';
import { qrSvg } from './qrcode.js';

export const ROVGO_SUBSCRIPTION_IBAN = 'CH1180808006734009663';

export function splitMilestoneAmounts(amount) {
  const total = Math.round(Number(amount) * 100) / 100;
  const deposit = Math.round(total * 30) / 100;
  const remainder = Math.round((total - deposit) * 100) / 100;
  return { total, deposit, remainder };
}

function money(value) {
  const amount = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(amount) || amount < 0) return '';
  return amount.toFixed(2);
}

function countryCode(value) {
  const raw = asTrimmedString(value).toUpperCase();
  return raw === 'LI' ? 'LI' : 'CH';
}

export function buildSpcPayload({
  iban,
  creditor,
  debtor,
  amount,
  currency = 'CHF',
  message = '',
  reference = ''
}) {
  const cleanIban = normalizeIban(iban);
  const lines = [
    'SPC',
    '0200',
    '1',
    cleanIban,
    'S',
    sanitizeLimited(creditor.name, 70, ''),
    sanitizeLimited(creditor.street, 70, ''),
    sanitizeLimited(creditor.building_number, 16, ''),
    sanitizeLimited(creditor.postal_code, 16, ''),
    sanitizeLimited(creditor.city, 35, ''),
    countryCode(creditor.country),
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    amount == null || amount === '' ? '' : money(amount),
    currency === 'EUR' ? 'EUR' : 'CHF',
    'S',
    sanitizeLimited(debtor.name, 70, ''),
    sanitizeLimited(debtor.street, 70, ''),
    sanitizeLimited(debtor.building_number, 16, ''),
    sanitizeLimited(debtor.postal_code, 16, ''),
    sanitizeLimited(debtor.city, 35, ''),
    countryCode(debtor.country),
    reference ? 'SCOR' : 'NON',
    sanitizeLimited(reference, 27, ''),
    sanitizeLimited(message, 140, ''),
    'EPD'
  ];
  return lines.join('\n');
}

function partyFrom(input, fallback = {}) {
  return {
    name: sanitizeLimited(input && (input.name || input.company_name), 70, fallback.name || ''),
    street: sanitizeLimited(input && (input.street || input.address), 70, fallback.street || ''),
    building_number: sanitizeLimited(input && input.building_number, 16, fallback.building_number || ''),
    postal_code: sanitizeLimited(input && input.postal_code, 16, fallback.postal_code || ''),
    city: sanitizeLimited(input && input.city, 35, fallback.city || ''),
    country: countryCode((input && input.country) || fallback.country || 'CH')
  };
}

export function validateQrBillInput(partner, body) {
  const iban = normalizeIban(partner && partner.iban);
  if (!isValidSwissIban(iban)) {
    return { ok: false, status: 400, error: 'Partner Swiss IBAN is missing or invalid' };
  }
  if (iban === ROVGO_SUBSCRIPTION_IBAN) {
    return { ok: false, status: 400, error: 'QR-Rechnung must use the partner IBAN' };
  }
  const amount = Number(body && body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, status: 400, error: 'Amount must be a positive CHF value' };
  }
  const creditor = partyFrom({
    name: partner.company_name,
    street: partner.street || partner.address,
    postal_code: partner.postal_code,
    city: partner.city,
    country: partner.country
  });
  if (!creditor.name || !creditor.postal_code || !creditor.city) {
    return { ok: false, status: 400, error: 'Partner name, postal code, and city are required' };
  }
  const debtor = partyFrom(body.debtor || body.customer || {});
  if (!debtor.name) {
    return { ok: false, status: 400, error: 'Customer name is required' };
  }
  const mode = asTrimmedString(body.mode) === 'milestone_30_70' ? 'milestone_30_70' : 'single';
  return {
    ok: true,
    iban,
    amount: Math.round(amount * 100) / 100,
    creditor,
    debtor,
    mode,
    message: sanitizeLimited(body.message, 140, ''),
    order_tracking_id: sanitizeLimited(body.order_tracking_id || body.auftragsnummer, 32, '')
  };
}

function billBlock({ title, payload, iban, creditor, debtor, amount, message, orderId }) {
  const svg = qrSvg(payload, { swissCross: true, scale: 3, label: 'Swiss QR-bill' });
  return `<section class="bill">
    <h2>${escapeHtml(title)}</h2>
    <div class="sheet">
      <aside class="receipt">
        <p class="kicker">Empfangsschein</p>
        <p><strong>Konto / Zahlbar an</strong><br>${escapeHtml(formatIban(iban))}<br>${escapeHtml(creditor.name)}<br>${escapeHtml(creditor.street)}<br>${escapeHtml([creditor.postal_code, creditor.city].filter(Boolean).join(' '))}</p>
        <p><strong>Zahlbar durch</strong><br>${escapeHtml(debtor.name)}<br>${escapeHtml(debtor.street)}<br>${escapeHtml([debtor.postal_code, debtor.city].filter(Boolean).join(' '))}</p>
        <p><strong>Währung</strong> CHF<br><strong>Betrag</strong> ${escapeHtml(money(amount))}</p>
        <p class="accept">Annahmestelle</p>
      </aside>
      <div class="payment">
        <p class="kicker">Zahlteil</p>
        <div class="qr">${svg}</div>
        <div class="meta">
          <p><strong>Konto / Zahlbar an</strong><br>${escapeHtml(formatIban(iban))}<br>${escapeHtml(creditor.name)}<br>${escapeHtml(creditor.street)}<br>${escapeHtml([creditor.postal_code, creditor.city].filter(Boolean).join(' '))}</p>
          ${orderId ? `<p><strong>Auftragsnummer</strong><br>${escapeHtml(orderId)}</p>` : ''}
          ${message ? `<p><strong>Zusätzliche Informationen</strong><br>${escapeHtml(message)}</p>` : ''}
          <p><strong>Zahlbar durch</strong><br>${escapeHtml(debtor.name)}<br>${escapeHtml(debtor.street)}<br>${escapeHtml([debtor.postal_code, debtor.city].filter(Boolean).join(' '))}</p>
          <p><strong>Währung</strong> CHF &nbsp; <strong>Betrag</strong> ${escapeHtml(money(amount))}</p>
        </div>
      </div>
    </div>
  </section>`;
}

export function renderQrBillDocument(validated) {
  const messageBase = [validated.order_tracking_id ? `Auftragsnummer ${validated.order_tracking_id}` : '', validated.message]
    .filter(Boolean)
    .join(' · ');
  const bills = [];
  if (validated.mode === 'milestone_30_70') {
    const split = splitMilestoneAmounts(validated.amount);
    bills.push({
      title: 'Anzahlung (30%)',
      amount: split.deposit,
      message: `${messageBase}${messageBase ? ' · ' : ''}Anzahlung 30%`
    });
    bills.push({
      title: 'Schlussrechnung nach Abnahme (70%)',
      amount: split.remainder,
      message: `${messageBase}${messageBase ? ' · ' : ''}Schlussrechnung 70%`
    });
  } else {
    bills.push({
      title: 'Swiss QR-Rechnung',
      amount: validated.amount,
      message: messageBase
    });
  }

  const sections = bills.map((bill) => {
    const payload = buildSpcPayload({
      iban: validated.iban,
      creditor: validated.creditor,
      debtor: validated.debtor,
      amount: bill.amount,
      currency: 'CHF',
      message: bill.message
    });
    return {
      ...bill,
      payload,
      html: billBlock({
        title: bill.title,
        payload,
        iban: validated.iban,
        creditor: validated.creditor,
        debtor: validated.debtor,
        amount: bill.amount,
        message: bill.message,
        orderId: validated.order_tracking_id
      })
    };
  });

  const html = `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Swiss QR-Rechnung · ${escapeHtml(validated.creditor.name)}</title>
  <style>
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #111; background: #f6f6f4; }
    main { max-width: 980px; margin: 0 auto; padding: 24px; }
    h1 { color: #111111; }
    .brand { color: #E05A50; font-weight: 900; }
    .bill { background: #fff; border: 1px solid #dfe3e8; border-radius: 12px; padding: 18px; margin: 18px 0; }
    .sheet { display: grid; grid-template-columns: 62mm 1fr; gap: 12px; }
    .receipt, .payment { border: 1px solid #111; padding: 8px; min-height: 105mm; }
    .kicker { font-weight: 800; margin-top: 0; }
    .qr svg { width: 46mm; height: 46mm; }
    .accept { margin-top: 24px; border-top: 1px dashed #999; padding-top: 8px; }
    @media print {
      body { background: #fff; }
      main { padding: 0; }
      .no-print { display: none; }
      .bill { break-after: page; border: 0; }
      @page { size: A4; margin: 8mm; }
    }
  </style>
</head>
<body>
  <main>
    <p class="brand">ROVGO.</p>
    <h1>Swiss QR-Rechnung</h1>
    <p class="no-print">Zahlbar direkt an das Partner-IBAN. Drucken oder als PDF speichern.</p>
    <p class="no-print"><button onclick="window.print()">Drucken / PDF</button></p>
    ${sections.map((section) => section.html).join('\n')}
  </main>
</body>
</html>`;

  return {
    html,
    bills: sections.map((section) => ({
      title: section.title,
      amount: section.amount,
      payload: section.payload
    }))
  };
}
