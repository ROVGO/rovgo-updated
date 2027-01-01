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

function formatDate(value) {
  const raw = asTrimmedString(value);
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : raw;
}

function ltr(value) {
  return `<bdi dir="ltr">${escapeHtml(value)}</bdi>`;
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
    html, body { min-height: 100%; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #f6f6f4; color: #111; }
    main { max-width: 720px; margin: 0 auto; padding: 28px 20px 48px; }
    .logo { display: block; width: 148px; height: auto; margin: 0 0 18px; }
    h1 { font-size: 26px; margin: 0 0 8px; color: #E05A50; }
    h1:after { content: ""; display: block; width: 42px; height: 4px; background: #E05A50; margin-top: 8px; border-radius: 2px; }
    .muted { color: #646c73; }
    label { display: block; font-weight: 700; margin: 12px 0 6px; }
    input, select, textarea { width: 100%; min-height: 44px; box-sizing: border-box; padding: 8px 10px; border: 2px solid #7d8791; border-radius: 8px; font: inherit; }
    button, .btn { display: inline-block; background: #E60000; color: #fff; border: 0; border-radius: 8px; min-height: 44px; padding: 0 16px; font-weight: 800; text-decoration: none; line-height: 44px; }
    .card { background: #fff; border: 1px solid #dfe3e8; border-radius: 12px; padding: 16px; margin: 12px 0; }
    .line { margin: 6px 0; }
    @media print { button, .no-print { display: none; } }
  </style>
</head>
<body>
  <main>
    <img class="logo" src="/icons/rovgo-logo.svg" alt="ROVGO." width="148" height="30">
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
      <p>${escapeHtml(copy.t.summary)} · ${ltr(request.tracking_id || '')}</p>
      <p><strong>${escapeHtml(copy.t.area)}:</strong> ${escapeHtml(areaOf(request))}</p>
      <p>${escapeHtml(summary)}</p>
      <form method="post" action="/api/v1/match?action=accept">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <label>${escapeHtml(copy.t.price)}</label>
        <input name="price_chf" type="number" min="1" step="0.05" required>
        <label>${escapeHtml(copy.t.hours)}</label>
        <input name="estimated_hours" type="number" min="0.25" step="0.25">
        <p class="muted">${escapeHtml(copy.t.feeRule)}</p>
        <p><button type="submit">${escapeHtml(copy.t.confirmAccept)}</button></p>
      </form>`
  });
}

export function offerFormPage(request, token) {
  const copy = matchingCopy(request.language || request.lang);
  const basis = asTrimmedString(request.recurrence) || 'once';
  const recurring = basis === 'weekly' || basis === 'monthly';
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${copy.t.offerTitle}`,
    body: `<h1>${escapeHtml(copy.t.offerTitle)}</h1>
      <p>${escapeHtml(copy.t.summary)} · ${ltr(request.tracking_id || '')}</p>
      <p><strong>${escapeHtml(copy.t.area)}:</strong> ${escapeHtml(areaOf(request))}</p>
      <p>${escapeHtml(anonymizeDescription(request.description))}</p>
      <form method="post">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <label>${escapeHtml(copy.t.price)}</label>
        <input name="price_chf" type="number" min="1" step="0.05" required>
        <label>${escapeHtml(copy.t.fixed)} / ${escapeHtml(copy.t.estimate)}</label>
        <select name="price_kind"><option value="fixed">${escapeHtml(copy.t.fixed)}</option><option value="estimate">${escapeHtml(copy.t.estimate)}</option></select>
        <label>${escapeHtml(copy.t.basis)}</label>
        <select name="price_basis">
          <option value="once"${basis === 'once' ? ' selected' : ''}>${escapeHtml(copy.t.once)}</option>
          <option value="weekly"${basis === 'weekly' ? ' selected' : ''}>${escapeHtml(copy.t.weekly)}</option>
          <option value="monthly"${basis === 'monthly' ? ' selected' : ''}>${escapeHtml(copy.t.monthly)}</option>
          <option value="hourly"${basis === 'hourly' ? ' selected' : ''}>${escapeHtml(copy.t.hourly)}</option>
        </select>
        <label>${escapeHtml(copy.t.hours)}</label>
        <input name="estimated_hours" type="number" min="0.25" step="0.25">
        <p class="muted">${escapeHtml(copy.t.feeRule)}</p>
        <label>${escapeHtml(copy.t.earliest)}</label>
        <input name="earliest_date" type="date">
        ${recurring ? `<label>${escapeHtml(copy.t.notice)}</label><input name="notice_terms" maxlength="160">` : ''}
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
      <p class="line">${ltr(`CHF ${offer.price_chf}`)} · ${escapeHtml(kind)} · ${escapeHtml(copy.t[offer.price_basis] || offer.price_basis || '')}</p>
      ${offer.fee_preview ? `<p class="line">${escapeHtml(copy.t.feeTitle)}: ${escapeHtml(offer.fee_preview)}</p>` : ''}
      <p class="line">${escapeHtml(copy.t.earliest)}: ${ltr(formatDate(offer.earliest_date) || '-')}</p>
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
      <p>${escapeHtml(copy.t.summary)} · ${ltr(request.tracking_id || '')}</p>
      ${cards || `<p>${escapeHtml(copy.t.waiting)}</p>`}`
  });
}

export function confirmationPage({ request, partner, deal, showContacts }) {
  const copy = matchingCopy(request.language || request.lang);
  const basis = deal.price_basis || request.recurrence || 'once';
  const recurring = basis === 'weekly' || basis === 'monthly';
  const hourly = basis === 'hourly' || deal.price_kind === 'estimate';
  const remote = Number(request.remote_service) === 1;
  const rtl = copy.lang === 'ar';
  const amount = deal.price_chf != null ? `CHF ${deal.price_chf}` : '';
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${copy.t.confirmTitle}`,
    body: `<h1>${escapeHtml(copy.t.confirmTitle)}</h1>
      <p>${escapeHtml(copy.t.confirmThanks)}</p>
      <p class="line"><strong>${escapeHtml(copy.t.dealNo)}:</strong> ${ltr(deal.reference || request.tracking_id || '')}</p>
      <p class="line"><strong>${escapeHtml(copy.t.provider)}:</strong> ${escapeHtml(partner.company_name || '')}</p>
      <p class="line">${escapeHtml(anonymizeDescription(request.description, 400))}</p>
      ${amount ? `<p class="line"><strong>${escapeHtml(copy.t.price)}:</strong> ${rtl ? ltr(amount) : escapeHtml(amount)} · ${escapeHtml(deal.price_kind === 'estimate' ? copy.t.estimate : copy.t.fixed)} · ${escapeHtml(copy.t[basis] || basis)}</p>` : ''}
      ${recurring ? `<p class="line"><strong>${escapeHtml(copy.t.start)}:</strong> ${ltr(formatDate(deal.earliest_date) || '-')}</p><p class="line"><strong>${escapeHtml(copy.t.notice)}:</strong> ${escapeHtml(deal.notice_terms || '-')}</p>` : ''}
      ${hourly ? `<p class="line">${escapeHtml(copy.t.hourly)} / ${escapeHtml(copy.t.estimate)}</p>` : ''}
      ${remote ? `<p class="line">${escapeHtml(copy.t.remote)}</p>` : `<p class="line"><strong>${escapeHtml(copy.t.area)}:</strong> ${escapeHtml(areaOf(request))}</p>`}
      ${showContacts ? `<p><strong>${escapeHtml(copy.t.contacts)}</strong></p>
        <p class="line">${escapeHtml(copy.t.customer)}: ${escapeHtml(request.customer_name || '')}</p>
        <p class="line">${ltr(request.customer_email || '')}</p>
        <p class="line">${ltr(request.customer_phone || '-')}</p>
        <p class="line">${escapeHtml(copy.t.provider)}: ${escapeHtml(partner.company_name || '')}</p>
        <p class="line">${ltr(partner.email || '')}</p>
        <p class="line">${ltr(partner.phone || '-')}</p>` : ''}
      <p class="muted">${escapeHtml(copy.t.commission)}</p>
      <p class="no-print"><button type="button" onclick="window.print()">${escapeHtml(copy.t.print)}</button></p>`
  });
}

export function feePage({ request, deal, side, token, paid }) {
  const copy = matchingCopy(request && (request.language || request.lang));
  const fee = side === 'customer' ? deal.customer_fee_minor : deal.partner_fee_minor;
  const already = side === 'customer' ? Number(deal.customer_paid) === 1 : Number(deal.partner_paid) === 1;
  const done = deal.status === 'completed';
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${copy.t.feeTitle}`,
    body: `<h1>${escapeHtml(copy.t.feeTitle)}</h1>
      <p>${escapeHtml(copy.t.summary)} · ${ltr(request.tracking_id || '')}</p>
      <p>${escapeHtml(copy.t.feeLead)} <strong>${escapeHtml(formatFeeSafe(fee))}</strong></p>
      <p class="muted">${escapeHtml(copy.t.feeBasis)}: ${escapeHtml(copy.t[deal.price_basis] || deal.basis_note || '')}${deal.estimated_hours ? ` · ${escapeHtml(String(deal.estimated_hours))} h` : ''} · CHF ${escapeHtml(String(deal.price_chf || ''))}</p>
      <p class="muted">${escapeHtml(copy.t.feeLocked)}</p>
      ${done ? `<p>${escapeHtml(copy.t.confirmThanks)}</p>` : already || paid ? `<p>${escapeHtml(copy.t.feeWait)}</p>` : `<form method="post">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <p><button type="submit">${escapeHtml(copy.t.feePay)}</button></p>
      </form>`}`
  });
}

function formatFeeSafe(minor) {
  return `CHF ${((Number(minor) || 0) / 100).toFixed(2)}`;
}

export function gatePage(partner, stripeUrl, lang) {
  const copy = matchingCopy(lang || partner.language || 'de');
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

export function optOutPage(partner, token, done) {
  const copy = matchingCopy(partner && partner.language);
  return layout({
    lang: copy.lang,
    dir: copy.dir,
    title: `ROVGO. · ${copy.t.optOut}`,
    body: done
      ? `<h1>${escapeHtml(copy.t.optOut)}</h1><p>${escapeHtml(copy.t.optOutDone)}</p>`
      : `<h1>${escapeHtml(copy.t.optOut)}</h1>
        <form method="post">
          <input type="hidden" name="token" value="${escapeHtml(token)}">
          <p><button type="submit">${escapeHtml(copy.t.optOut)}</button></p>
        </form>`
  });
}
