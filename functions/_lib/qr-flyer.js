import { SITE_ORIGIN, asTrimmedString } from './platform.js';
import { escapeHtml } from './private-response.js';
import { qrSvg } from './qrcode.js';

export function partnerDirectQuoteUrl(slug) {
  return `${SITE_ORIGIN}/?partner=${encodeURIComponent(asTrimmedString(slug))}`;
}

export function renderQrFlyer(partner) {
  const url = partnerDirectQuoteUrl(partner.slug);
  const svg = qrSvg(url, { scale: 5, label: 'ROVGO Direktlink' });
  const place = [partner.sector, partner.city].filter(Boolean).join(' · ');
  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>QR Flyer · ${escapeHtml(partner.company_name)}</title>
  <style>
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #f6f6f4; color: #111111; }
    main { width: 148mm; min-height: 210mm; margin: 16px auto; background: #fff; padding: 16mm 12mm; box-sizing: border-box; border-top: 8px solid #E05A50; }
    .brand { color: #E05A50; font-weight: 900; font-size: 28px; }
    h1 { color: #111111; font-size: 26px; }
    .callout { background: #fff7f6; border: 1px solid rgba(224,90,80,0.3); border-radius: 12px; padding: 12px; font-weight: 800; color: #E05A50; }
    .qr { text-align: center; margin: 18px 0; }
    .qr svg { width: 62mm; height: 62mm; }
    @media print {
      body { background: #fff; }
      main { margin: 0; }
      .no-print { display: none; }
      @page { size: A5; margin: 8mm; }
    }
  </style>
</head>
<body>
  <main>
    <div class="brand">ROVGO.</div>
    <h1>${escapeHtml(partner.company_name)}</h1>
    <p>${escapeHtml(place || 'Schweiz')}</p>
    <p class="callout">0% Provision im Abo oder 5% pro Auftrag ohne Abo · Direkt-Offerte über ROVGO</p>
    <div class="qr">${svg}</div>
    <p>Scannen für eine direkte Anfrage:<br>${escapeHtml(url)}</p>
    <p class="no-print"><button onclick="window.print()">Drucken / PDF</button></p>
  </main>
</body>
</html>`;
}
