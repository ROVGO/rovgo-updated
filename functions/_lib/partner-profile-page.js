import { escapeHtml } from './private-response.js';
import { SITE_ORIGIN, asTrimmedString, resolveSector } from './platform.js';
import { partnerReviewStats } from './reviews.js';
import { safeFirst } from './db.js';

const TRADE_SECTORS = new Set(['C', 'F', 'H', 'O']);

function nogaLabel(sectorKey) {
  const resolved = resolveSector(sectorKey);
  const key = resolved ? resolved.key : asTrimmedString(sectorKey);
  const names = {
    A: 'A 01-03', B: 'B 05-09', C: 'C 10-33', D: 'D 35', E: 'E 36-39',
    F: 'F 41-43', G: 'G 45-47', H: 'H 49-53', I: 'I 55-56', J: 'J 58-63',
    K: 'K 61-63', L: 'L 64-66', M: 'M 68', N: 'N 69-75', O: 'O 77-82',
    P: 'P 84', Q: 'Q 85', R: 'R 86-88', S: 'S 90-93', T: 'T 94-96',
    U: 'U 97-98', V: 'V 99', ROVGO: 'ROVGO'
  };
  const noga = names[key] || key || 'ROVGO';
  const name = resolved && resolved.name ? resolved.name : key;
  return { key, noga, name };
}

function uidLooksChecked(partner) {
  const uid = asTrimmedString(partner && (partner.uid || partner.uid_number || partner.uidNumber));
  return /^CHE-\d{3}\.\d{3}\.\d{3}/i.test(uid);
}

export function partnerBadges(partner) {
  const badges = ['Registriert'];
  const sector = asTrimmedString(partner && partner.sector).toUpperCase();
  if (TRADE_SECTORS.has(sector) || Number(partner && partner.efz_eba) === 1) {
    badges.push('EFZ & EBA');
  }
  if (uidLooksChecked(partner)) badges.push('UID-geprüft');
  return badges;
}

export async function loadVerifiedPartner(env, slug, { strict = false } = {}) {
  const clean = asTrimmedString(slug).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 64);
  if (!clean) return { ok: true, partner: null };
  const partner = await safeFirst(
    env,
    `SELECT * FROM partners WHERE LOWER(slug) = LOWER(?) LIMIT 1`,
    [clean]
  );
  if (strict && !partner.ok) return { ok: false, partner: null, slug: clean };
  if (partner.ok && partner.row) {
    const status = asTrimmedString(partner.row.status).toLowerCase();
    if (status && status !== 'active' && status !== 'verified') {
      return { ok: true, partner: null, slug: clean };
    }
    return { ok: true, partner: partner.row, slug: clean };
  }
  const provider = await safeFirst(
    env,
    `SELECT * FROM providers WHERE LOWER(slug) = LOWER(?) LIMIT 1`,
    [clean]
  );
  if (strict && !provider.ok) return { ok: false, partner: null, slug: clean };
  if (provider.ok && provider.row) {
    const status = asTrimmedString(provider.row.status).toLowerCase() || 'active';
    if (status !== 'active' && status !== 'verified') {
      return { ok: true, partner: null, slug: clean };
    }
    return { ok: true, partner: provider.row, slug: clean };
  }
  return { ok: partner.ok || provider.ok, partner: null, slug: clean };
}

function pageShell({ title, description, canonical, body, jsonLd, status = 200 }) {
  const ld = jsonLd
    ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`
    : '';
  const html = `<!DOCTYPE html>
<html lang="de-CH">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script src="/i18n.js?v=20261230c" defer></script>
  <script type="module" src="/rovgo-ai-widget.js"></script>
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <meta name="robots" content="${status === 200 ? 'index,follow' : 'noindex,follow'}">
  <style>
    :root { color-scheme: light; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #f6f6f4; color: #1c1f23; }
    main { max-width: 760px; margin: 0 auto; padding: 28px 18px 48px; }
    .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; padding: 24px; box-shadow: 0 10px 24px rgba(0,0,0,0.04); }
    h1 { margin: 0 0 8px; font-size: 28px; }
    .meta { color: #4b5563; margin: 0 0 16px; }
    .badges { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 18px; }
    .badge { display: inline-flex; align-items: center; gap: 6px; background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; border-radius: 999px; padding: 6px 10px; font-size: 13px; font-weight: 700; }
    .cta { display: inline-block; background: #D52B1E; color: #fff; text-decoration: none; border-radius: 8px; min-height: 44px; line-height: 44px; padding: 0 16px; font-weight: 800; }
    .reviews { margin-top: 22px; }
    .review { border-top: 1px solid #eee; padding: 12px 0; }
    .embed { margin-top: 22px; }
    textarea { width: 100%; min-height: 92px; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; caret-color: #E05A50; }
    textarea:focus { outline: none; border-color: #E05A50; box-shadow: 0 0 0 3px rgba(224,90,80,0.18); }
    label { display: block; font-weight: 700; margin-bottom: 6px; }
    button.copy { margin-top: 8px; min-height: 40px; border-radius: 8px; border: 1.5px solid #D52B1E; background: #fff; font-weight: 700; cursor: pointer; }
    footer { margin-top: 28px; color: #6b7280; font-size: 13px; }
    a { color: #D52B1E; }
  </style>
  ${ld}
</head>
<body>
  <main>
    ${body}
    <footer>ROVGO · Koppigenstrasse 13, 3427 Utzenstorf · <a href="https://rovgo.ch/">rovgo.ch</a> · rovgo.com</footer>
  </main>
</body>
</html>`;
  return html;
}

export function renderPartnerNotFound(slug) {
  const safeSlug = escapeHtml(asTrimmedString(slug) || 'partner');
  return pageShell({
    title: 'Partner nicht gefunden · ROVGO',
    description: 'Dieses Partnerprofil ist auf ROVGO nicht verfügbar.',
    canonical: `${SITE_ORIGIN}/p/${safeSlug}`,
    status: 404,
    body: `<div class="card">
      <h1>Partnerprofil nicht gefunden</h1>
      <p class="meta">Für «${safeSlug}» liegt kein ROVGO Partnerprofil vor.</p>
      <p><a class="cta" href="https://rovgo.ch/?country=CH">Zur ROVGO Startseite</a></p>
    </div>`
  });
}

export async function renderPartnerProfilePage(env, partner) {
  const slug = asTrimmedString(partner.slug);
  const name = asTrimmedString(partner.company_name) || slug;
  const canton = asTrimmedString(partner.canton);
  const plz = asTrimmedString(partner.postal_code);
  const city = asTrimmedString(partner.city);
  const sector = nogaLabel(partner.sector || partner.category);
  const badges = partnerBadges(partner);
  const stats = await partnerReviewStats(env, slug);
  const canonical = `${SITE_ORIGIN}/p/${encodeURIComponent(slug)}`;
  const cta = `${SITE_ORIGIN}/?sector=${encodeURIComponent(sector.key || '')}&country=CH`;
  const badgeUrl = `${SITE_ORIGIN}/api/v1/badge/${encodeURIComponent(slug)}.svg`;
  const embed = `<a href="${canonical}"><img src="${badgeUrl}" alt="Registriert bei ROVGO" width="280" height="48"></a>`;
  const place = [plz, city, canton ? `Kanton ${canton}` : ''].filter(Boolean).join(' · ') || 'Schweiz';
  const reviewsHtml = (stats.reviews || []).map((review) => (
    `<article class="review"><strong>${escapeHtml(String(review.rating))} / 5</strong> · ${escapeHtml(review.reviewer_display_name || 'Kunde')}<p>${escapeHtml(review.comment || '')}</p></article>`
  )).join('') || '<p class="meta">Noch keine veröffentlichten Bewertungen.</p>';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name,
    url: canonical,
    address: {
      '@type': 'PostalAddress',
      postalCode: plz || undefined,
      addressLocality: city || undefined,
      addressRegion: canton || undefined,
      addressCountry: 'CH'
    }
  };
  if (stats.review_count) {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: stats.average_rating,
      reviewCount: stats.review_count,
      bestRating: 5,
      worstRating: 1
    };
    jsonLd.review = (stats.reviews || []).slice(0, 10).map((review) => ({
      '@type': 'Review',
      reviewRating: { '@type': 'Rating', ratingValue: review.rating, bestRating: 5 },
      author: { '@type': 'Person', name: review.reviewer_display_name || 'Kunde' },
      reviewBody: review.comment || ''
    }));
  }

  const html = pageShell({
    title: `${name} · Registriert bei ROVGO`,
    description: `${name} ist ein registrierter ROVGO Partner in ${place}. 0% Provision im Abo oder 5% pro Auftrag ohne Abo.`,
    canonical,
    jsonLd,
    body: `<div class="card">
      <p class="meta">Registriertes Partnerprofil</p>
      <h1>${escapeHtml(name)}</h1>
      <p class="meta">${escapeHtml(place)} · NOGA 2025 ${escapeHtml(sector.noga)} · ${escapeHtml(sector.name || '')}</p>
      <div class="badges">${badges.map((badge) => `<span class="badge">${escapeHtml(badge)}</span>`).join('')}</div>
      <p><a class="cta" href="${escapeHtml(cta)}">Anfrage in diesem Sektor senden</a></p>
      <section class="reviews">
        <h2>Verifizierte Bewertungen</h2>
        ${stats.review_count ? `<p class="meta">${escapeHtml(String(stats.average_rating))} / 5 · ${escapeHtml(String(stats.review_count))} Bewertungen</p>` : ''}
        ${reviewsHtml}
      </section>
      <section class="embed">
        <h2>Registriert bei ROVGO</h2>
        <p class="meta">Betten Sie das Badge auf Ihrer Website ein. Der Link führt zurück auf dieses Profil.</p>
        <p><img src="${escapeHtml(badgeUrl)}" alt="Registriert bei ROVGO" width="280" height="48"></p>
        <label for="badgeEmbed">HTML-Snippet</label>
        <textarea id="badgeEmbed" readonly>${escapeHtml(embed)}</textarea>
        <button type="button" class="copy" id="copyBadge">Snippet kopieren</button>
      </section>
    </div>
    <script>
      (function () {
        var button = document.getElementById("copyBadge");
        var field = document.getElementById("badgeEmbed");
        if (!button || !field) return;
        button.addEventListener("click", function () {
          field.select();
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(field.value).catch(function () {});
          }
          button.textContent = "Kopiert";
        });
      })();
    </script>`
  });
  return html;
}

export function renderBadgeSvg(slug) {
  const safe = escapeHtml(asTrimmedString(slug) || 'partner');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="280" height="48" viewBox="0 0 280 48" role="img" aria-label="Registriert bei ROVGO">
  <rect width="280" height="48" rx="8" fill="#ffffff" stroke="#D52B1E" stroke-width="2"/>
  <rect x="0" y="0" width="8" height="48" rx="2" fill="#D52B1E"/>
  <circle cx="28" cy="24" r="9" fill="#16a34a"/>
  <path d="M24 24.5 l2.6 2.6 6-6.2" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="44" y="21" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="700" fill="#111827">Registriert bei ROVGO</text>
  <text x="44" y="36" font-family="Arial, Helvetica, sans-serif" font-size="10" fill="#4b5563">${safe}</text>
</svg>`;
}
