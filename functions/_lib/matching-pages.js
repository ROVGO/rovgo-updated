import { anonymizeDescription } from './geo.js';
import { matchingCopy } from './matching-copy.js';
import { escapeHtml } from './private-response.js';
import { asTrimmedString } from './platform.js';

export const MATCHING_PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow'
};

export function matchingHtml(html, status = 200) {
  return new Response(html, { status, headers: MATCHING_PAGE_HEADERS });
}

function layout({ lang, dir, title, body }) {
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}" dir="${escapeHtml(dir)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <meta name="referrer" content="no-referrer">
  <title>${escapeHtml(title)}</title>
  <style>
    body { margin: 0; font-family: Georgia, "Times New Roman", serif; background: #f6f4f1; color: #1a1a1a; }
    main { max-width: 720px; margin: 32px auto; background: #fff; padding: 28px; border-top: 6px solid #D52B1E; }
    h1 { font-size: 26px; margin: 0 0 12px; }
    .muted { color: #555; }
    label { display: block; font-weight: 700; margin: 12px 0 6px; }
    input, select, textarea { width: 100%; min-height: 44px; box-sizing: border-box; padding: 8px 10px; }
    button, .btn { display: inline-block; background: #D52B1E; color: #fff; border: 0; border-radius: 8px; min-height: 44px; padding: 0 16px; font-weight: 800; text-decoration: none; line-height: 44px; }
    .card { border: 1px solid #e6e1da; border-radius: 12px; padding: 16px; margin: 12px 0; }
    @media print { button, .no-print { display: none; } }
  </style>
</head>
<body>
  <main>
    <p class="muted">ROVGO. · 3427 Utzenstorf</p>
    ${body}
  </main>
</body>
</html>`;
}

function areaOf(request) {
  return [request.postal_code, request.city].filter(Boolean).join(' ') || request.canton || 'CH';
}

export function statusPage(request, heading, message) {
  const copy = matchingCopy(request && (request.language || request.lang));
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${heading}`,
    body: `<h1>${escapeHtml(heading)}</h1><p>${escapeHtml(message)}</p>`
  });
}

export function confirmAcceptPage(request, token) {
  const copy = matchingCopy(request.language || request.lang);
  const summary = anonymizeDescription(request.description);
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${copy.t.sofort}`,
    body: `<h1>${escapeHtml(copy.t.sofort)}</h1>
      <p>${escapeHtml(copy.t.summary)} · ${escapeHtml(request.tracking_id || '')}</p>
      <p><strong>${escapeHtml(copy.t.area)}:</strong> ${escapeHtml(areaOf(request))}</p>
      <p>${escapeHtml(summary)}</p>
      <form method="post" action="/api/v1/match?action=accept">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <p><button type="submit">${escapeHtml(copy.t.confirmAccept)}</button></p>
      </form>`
  });
}

export function offerFormPage(request, token) {
  const copy = matchingCopy(request.language || request.lang);
  const basis = asTrimmedString(request.recurrence) || 'once';
  const basisLabel = copy.t[basis] || copy.t.once;
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${copy.t.offerTitle}`,
    body: `<h1>${escapeHtml(copy.t.offerTitle)}</h1>
      <p>${escapeHtml(copy.t.summary)} · ${escapeHtml(request.tracking_id || '')}</p>
      <p><strong>${escapeHtml(copy.t.area)}:</strong> ${escapeHtml(areaOf(request))}</p>
      <p>${escapeHtml(anonymizeDescription(request.description))}</p>
      <form method="post">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <label>${escapeHtml(copy.t.price)}</label>
        <input name="price_chf" type="number" min="1" step="0.05" required>
        <label>${escapeHtml(copy.t.fixed)} / ${escapeHtml(copy.t.estimate)}</label>
        <select name="price_kind"><option value="fixed">${escapeHtml(copy.t.fixed)}</option><option value="estimate">${escapeHtml(copy.t.estimate)}</option></select>
        <p class="muted">${escapeHtml(copy.t.basis)}: ${escapeHtml(basisLabel)}</p>
        <label>${escapeHtml(copy.t.earliest)}</label>
        <input name="earliest_date" type="date">
        <label>${escapeHtml(copy.t.notice)}</label>
        <input name="notice_terms" maxlength="160">
        <label>${escapeHtml(copy.t.note)}</label>
        <textarea name="note" maxlength="400"></textarea>
        <p><button type="submit">${escapeHtml(copy.t.sendOffer)}</button></p>
      </form>`
  });
}

export function offersListPage(request, offers, token) {
  const copy = matchingCopy(request.language || request.lang);
  const cards = (offers || []).map((offer) => {
    const kind = offer.price_kind === 'estimate' ? copy.t.estimate : copy.t.fixed;
    return `<article class="card">
      <p><strong>${escapeHtml(offer.company_name || copy.t.provider)}</strong></p>
      <p>CHF ${escapeHtml(String(offer.price_chf))} · ${escapeHtml(kind)} · ${escapeHtml(copy.t[offer.price_basis] || offer.price_basis || '')}</p>
      <p>${escapeHtml(copy.t.earliest)}: ${escapeHtml(offer.earliest_date || '-')}</p>
      ${offer.note ? `<p>${escapeHtml(offer.note)}</p>` : ''}
      <form method="post">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <input type="hidden" name="offer_id" value="${escapeHtml(String(offer.id))}">
        <button type="submit">${escapeHtml(copy.t.acceptOffer)}</button>
      </form>
    </article>`;
  }).join('');
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${copy.t.yourOffers}`,
    body: `<h1>${escapeHtml(copy.t.yourOffers)}</h1>
      <p>${escapeHtml(copy.t.summary)} · ${escapeHtml(request.tracking_id || '')}</p>
      ${cards || `<p>${escapeHtml(copy.t.waiting)}</p>`}`
  });
}

export function confirmationPage({ request, partner, deal, showContacts }) {
  const copy = matchingCopy(request.language || request.lang);
  const basis = deal.price_basis || request.recurrence || 'once';
  const recurring = basis === 'weekly' || basis === 'monthly';
  const hourly = basis === 'hourly' || deal.price_kind === 'estimate';
  const remote = Number(request.remote_service) === 1;
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${copy.t.confirmTitle}`,
    body: `<h1>${escapeHtml(copy.t.confirmTitle)}</h1>
      <p>${escapeHtml(copy.t.confirmThanks)}</p>
      <p><strong>${escapeHtml(copy.t.dealNo)}:</strong> ${escapeHtml(deal.reference || request.tracking_id || '')}</p>
      <p><strong>${escapeHtml(copy.t.provider)}:</strong> ${escapeHtml(partner.company_name || '')}</p>
      ${deal.price_chf != null ? `<p><strong>${escapeHtml(copy.t.price)}:</strong> ${escapeHtml(String(deal.price_chf))} · ${escapeHtml(deal.price_kind === 'estimate' ? copy.t.estimate : copy.t.fixed)} · ${escapeHtml(copy.t[basis] || basis)}</p>` : ''}
      ${recurring ? `<p><strong>${escapeHtml(copy.t.start)}:</strong> ${escapeHtml(deal.earliest_date || '-')}<br><strong>${escapeHtml(copy.t.notice)}:</strong> ${escapeHtml(deal.notice_terms || '-')}</p>` : ''}
      ${hourly ? `<p>${escapeHtml(copy.t.hourly)} / ${escapeHtml(copy.t.estimate)}</p>` : ''}
      ${remote ? `<p>${escapeHtml(copy.t.remote)}</p>` : `<p><strong>${escapeHtml(copy.t.area)}:</strong> ${escapeHtml(areaOf(request))}</p>`}
      ${showContacts ? `<p><strong>${escapeHtml(copy.t.contacts)}</strong><br>
        ${escapeHtml(copy.t.customer)}: ${escapeHtml(request.customer_name || '')} · ${escapeHtml(request.customer_email || '')} · ${escapeHtml(request.customer_phone || '-')}<br>
        ${escapeHtml(copy.t.provider)}: ${escapeHtml(partner.company_name || '')} · ${escapeHtml(partner.email || '')} · ${escapeHtml(partner.phone || '-')}</p>` : ''}
      <p class="muted">${escapeHtml(copy.t.commission)}</p>
      <p class="no-print"><button type="button" onclick="window.print()">${escapeHtml(copy.t.print)}</button></p>`
  });
}

export function gatePage(partner, stripeUrl) {
  const copy = matchingCopy('de');
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${copy.t.pay}`,
    body: `<h1>${escapeHtml(copy.t.pay)}</h1>
      <p>${escapeHtml(copy.t.gate)}</p>
      <p>${escapeHtml(partner.company_name || '')}</p>
      <p><a class="btn" href="${escapeHtml(stripeUrl)}">${escapeHtml(copy.t.pay)}</a></p>`
  });
}
