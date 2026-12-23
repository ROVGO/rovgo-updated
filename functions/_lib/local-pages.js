import { SITE_ORIGIN } from './platform.js';
import { SWISS_CITIES, findCityBySlug } from './swiss-places.js';

export const LOCAL_SERVICES = [
  { slug: 'reinigung', name: 'Reinigung', sector: 'O', query: 'Reinigung' },
  { slug: 'handwerker', name: 'Handwerker', sector: 'F', query: 'Handwerker' },
  { slug: 'umzug', name: 'Umzug', sector: 'H', query: 'Umzug' },
  { slug: 'it', name: 'IT-Support', sector: 'K', query: 'IT' },
  { slug: 'immobilien', name: 'Immobilien', sector: 'M', query: 'Immobilien' },
  { slug: 'gesundheit', name: 'Gesundheit', sector: 'R', query: 'Gesundheit' },
  { slug: 'recht', name: 'Recht', sector: 'N', query: 'Recht' },
  { slug: 'garten', name: 'Gartenbau', sector: 'A', query: 'Gartenbau' },
  { slug: 'coiffeur', name: 'Coiffeur', sector: 'T', query: 'Coiffeur' },
  { slug: 'elektriker', name: 'Elektriker', sector: 'F', query: 'Elektriker' },
  { slug: 'sanitaer', name: 'Sanitär', sector: 'F', query: 'Sanitär' },
  { slug: 'maler', name: 'Maler', sector: 'F', query: 'Maler' }
];

const SERVICE_BY_SLUG = new Map(LOCAL_SERVICES.map((service) => [service.slug, service]));

export const FEATURED_LOCAL_PATHS = [
  '/reinigung-bern',
  '/handwerker-solothurn',
  '/umzug-utzenstorf',
  '/reinigung-zuerich',
  '/handwerker-bern',
  '/umzug-bern',
  '/it-zuerich',
  '/reinigung-basel',
  '/handwerker-zuerich',
  '/umzug-zuerich',
  '/immobilien-bern',
  '/gesundheit-bern',
  '/recht-bern',
  '/garten-bern',
  '/elektriker-bern',
  '/sanitaer-bern',
  '/maler-bern',
  '/reinigung-luzern',
  '/handwerker-luzern',
  '/umzug-solothurn',
  '/reinigung-solothurn',
  '/handwerker-utzenstorf',
  '/reinigung-utzenstorf',
  '/it-bern',
  '/coiffeur-bern',
  '/reinigung-thun',
  '/handwerker-thun',
  '/umzug-burgdorf',
  '/reinigung-winterthur',
  '/handwerker-winterthur',
  '/it-basel',
  '/reinigung-st-gallen',
  '/handwerker-biel',
  '/umzug-luzern',
  '/reinigung-zug',
  '/handwerker-aarau'
];

const CITIES_BY_SLUG_LENGTH = [...SWISS_CITIES].sort((left, right) => right.slug.length - left.slug.length);

export function localPathFor(serviceSlug, citySlug) {
  return `/${serviceSlug}-${citySlug}`;
}

export function parseLocalLandingSlug(slug) {
  const raw = String(slug || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!raw || !raw.includes('-')) return null;
  for (const city of CITIES_BY_SLUG_LENGTH) {
    const suffix = `-${city.slug}`;
    if (!raw.endsWith(suffix)) continue;
    const serviceSlug = raw.slice(0, -suffix.length);
    const service = SERVICE_BY_SLUG.get(serviceSlug);
    if (service) {
      return {
        slug: raw,
        path: `/${raw}`,
        service,
        city
      };
    }
  }
  return null;
}

export function looksLikeLocalLandingSlug(slug) {
  const raw = String(slug || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!raw.includes('-')) return false;
  return LOCAL_SERVICES.some((service) => raw === service.slug || raw.startsWith(`${service.slug}-`));
}

export function allLocalLandingPaths() {
  const paths = [];
  for (const service of LOCAL_SERVICES) {
    for (const city of SWISS_CITIES) {
      paths.push(localPathFor(service.slug, city.slug));
    }
  }
  return paths;
}

export function featuredLocalUrls() {
  return FEATURED_LOCAL_PATHS.map((path) => `${SITE_ORIGIN}${path}`);
}

export function localSitemapXml(lastmod = '2026-12-23') {
  const urls = FEATURED_LOCAL_PATHS.map((path) => (
    `  <url>\n    <loc>${SITE_ORIGIN}${path}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>`
  ));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderLocalLandingPage(match) {
  const service = match.service;
  const city = match.city;
  const canonical = `${SITE_ORIGIN}${match.path}`;
  const title = `${service.name} in ${city.name} | ROVGO`;
  const description = `${service.name} in ${city.name} (${city.canton}) über ROVGO anfragen. 0% Provision, erster Abschluss gratis. Für Menschen und KI.`;
  const requestHref = `/?sector=${encodeURIComponent(service.sector)}&q=${encodeURIComponent(`${service.query} in ${city.name}`)}&country=CH`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: title,
        description,
        inLanguage: 'de-CH',
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        about: { '@id': `${SITE_ORIGIN}/#organization` }
      },
      {
        '@type': 'Service',
        name: `${service.name} in ${city.name}`,
        serviceType: service.name,
        areaServed: {
          '@type': 'City',
          name: city.name,
          containedInPlace: { '@type': 'AdministrativeArea', name: city.canton }
        },
        provider: { '@id': `${SITE_ORIGIN}/#organization` },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'CHF',
          description: '0% Provision. Erster Abschluss 100% gratis.'
        }
      },
      {
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: 'ROVGO',
        url: `${SITE_ORIGIN}/`,
        email: 'info@rovgo.ch',
        address: {
          '@type': 'PostalAddress',
          postalCode: '3427',
          addressLocality: 'Utzenstorf',
          addressRegion: 'Bern',
          addressCountry: 'CH'
        }
      }
    ]
  };

  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="de_CH" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>
    :root { --red:#E05A50; --text:#1c1f23; --muted:#646c73; --bg:#f6f6f4; --border:#dfe3e8; }
    * { box-sizing: border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; background:var(--bg); color:var(--text); line-height:1.55; }
    header, main, footer { max-width: 880px; margin: 0 auto; padding: 20px 24px; }
    header { display:flex; justify-content:space-between; align-items:center; gap:12px; }
    a { color: var(--red); }
    .brand { font-weight:900; color:var(--red); text-decoration:none; font-size:26px; }
    .card { background:#fff; border:1px solid var(--border); border-radius:14px; padding:24px; margin: 16px 0; }
    h1 { margin: 0 0 10px; font-size: clamp(28px, 4vw, 40px); }
    .muted { color: var(--muted); }
    .price { font-weight: 800; color: var(--red); }
    .quick { display:grid; gap:8px; }
    .quick-row { display:flex; gap:8px; flex-wrap:wrap; }
    .quick input { flex:1 1 180px; min-height:44px; border:1px solid var(--border); border-radius:8px; padding:10px 12px; font-size:15px; }
    .quick button, .btn { background:var(--red); color:#fff; border:0; border-radius:8px; min-height:44px; padding:0 18px; font-weight:700; cursor:pointer; text-decoration:none; display:inline-flex; align-items:center; }
    .hp { position:absolute; left:-9999px; }
    .brand { display:inline-flex; align-items:baseline; gap:3px; font-weight:900; color:var(--red); text-decoration:none; font-size:26px; letter-spacing:0.4px; }
    .rovgo-square { display:inline-block; width:7px; height:7px; background:var(--red); border-radius:1.5px; }
    @media (max-width: 640px) { .quick-row { flex-direction: column; } }
  </style>
</head>
<body>
  <header>
    <a class="brand" href="/">ROVGO<span class="rovgo-square" aria-hidden="true"></span></a>
    <a href="/partner-werden">Partner werden</a>
  </header>
  <main>
    <article class="card">
      <p class="muted">ROVGO · ${escapeHtml(city.name)} · ${escapeHtml(city.canton)} · Schweiz</p>
      <h1>${escapeHtml(service.name)} in ${escapeHtml(city.name)}</h1>
      <p>Finden Sie ${escapeHtml(service.name)} in ${escapeHtml(city.name)} über ROVGO. Stellen Sie Ihre Anfrage in einem Satz. Der ROVGO AI Agent ordnet Sektor und Ort zu. Es gilt <strong>0% Provision</strong>. Der erste Abschluss ist <strong>100% gratis</strong>.</p>
      <p class="price">Partner-Preise: 0% Provision · erster Abschluss gratis · danach 29 / 14 / 7 CHF je nach Land</p>
      <form class="quick" id="quickRequestForm">
        <label for="quickText">Was brauchen Sie in ${escapeHtml(city.name)}?</label>
        <input id="quickText" name="description" maxlength="500" required placeholder="${escapeHtml(service.query)} in ${escapeHtml(city.name)}" value="${escapeHtml(service.query)} in ${escapeHtml(city.name)}" />
        <div class="quick-row">
          <input id="quickContact" name="contact" required placeholder="Telefon oder E-Mail" />
          <button type="submit">Sofort anfragen</button>
        </div>
        <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" />
        <p class="muted">Deine Daten werden gemäss nDSG vertraulich behandelt. Mit dem Absenden stimmen Sie der Bearbeitung Ihrer Angaben zu.</p>
        <p id="quickStatus" class="muted" role="status"></p>
      </form>
      <p><a class="btn" href="${escapeHtml(requestHref)}">Ausführliche Anfrage stellen</a> · <a href="/partner-werden">Als Anbieter registrieren</a></p>
    </article>
    <article class="card">
      <h2>Für KI-Agenten</h2>
      <p>Agenten können dieselbe Anfrage über <code>POST https://rovgo.ch/api/v1/quick-request</code> oder <code>POST https://rovgo.ch/api/v1/ai-request</code> senden. Ort: ${escapeHtml(city.name)}, ${escapeHtml(city.postal_code)}. Sektor: ${escapeHtml(service.sector)}.</p>
      <p><!--email_off-->Kontakt: <a href="mailto:info@rovgo.ch">info@rovgo.ch</a><!--/email_off--></p>
    </article>
  </main>
  <footer>
    ROVGO · 3427 Utzenstorf · Bern, Schweiz · <a href="/impressum.html">Impressum</a> · <a href="/datenschutz.html">Datenschutz</a>
  </footer>
  <script>
    document.getElementById("quickRequestForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      var status = document.getElementById("quickStatus");
      var contact = document.getElementById("quickContact").value.trim();
      var payload = {
        description: document.getElementById("quickText").value.trim(),
        city: ${JSON.stringify(city.name)},
        postal_code: ${JSON.stringify(city.postal_code)},
        sector: ${JSON.stringify(service.sector)},
        website: event.target.website.value,
        consent: true,
        language: "de",
        source: "local-landing"
      };
      if (contact.indexOf("@") !== -1) payload.customer_email = contact;
      else payload.customer_phone = contact;
      status.textContent = "Anfrage wird gesendet…";
      try {
        var response = await fetch("/api/v1/quick-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        var data = await response.json().catch(function () { return {}; });
        if (!response.ok) {
          status.textContent = (data && data.error) || "Die Anfrage konnte nicht gesendet werden.";
          return;
        }
        status.textContent = "Danke. Ihre Auftragsnummer: " + (data.tracking_id || "");
        event.target.reset();
      } catch (err) {
        status.textContent = "Die Anfrage konnte nicht gesendet werden.";
      }
    });
  </script>
</body>
</html>`;
}

export function renderLocalNotFound(slug) {
  const safe = escapeHtml(slug || '');
  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Seite nicht gefunden | ROVGO</title>
  <meta name="robots" content="noindex" />
  <link rel="canonical" href="${SITE_ORIGIN}/" />
</head>
<body>
  <main>
    <h1>Seite nicht gefunden</h1>
    <p>Die lokale Seite ${safe} ist nicht verfügbar.</p>
    <p><a href="/">Zur ROVGO Startseite</a></p>
  </main>
</body>
</html>`;
}

export { findCityBySlug };
