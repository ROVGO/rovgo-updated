import { SITE_ORIGIN } from './platform.js';
import { SWISS_CITIES, findCityBySlug } from './swiss-places.js';

export const LOCAL_SERVICES = [
  { slug: 'reinigung', name: 'Reinigung', sector: 'O', query: 'Reinigung', lang: 'de' },
  { slug: 'handwerker', name: 'Handwerker', sector: 'F', query: 'Handwerker', lang: 'de' },
  { slug: 'umzug', name: 'Umzug', sector: 'H', query: 'Umzug', lang: 'de' },
  { slug: 'it', name: 'IT-Support', sector: 'K', query: 'IT', lang: 'de' },
  { slug: 'immobilien', name: 'Immobilien', sector: 'M', query: 'Immobilien', lang: 'de' },
  { slug: 'gesundheit', name: 'Gesundheit', sector: 'R', query: 'Gesundheit', lang: 'de' },
  { slug: 'recht', name: 'Recht', sector: 'N', query: 'Recht', lang: 'de' },
  { slug: 'garten', name: 'Gartenbau', sector: 'A', query: 'Gartenbau', lang: 'de' },
  { slug: 'coiffeur', name: 'Coiffeur', sector: 'T', query: 'Coiffeur', lang: 'de' },
  { slug: 'elektriker', name: 'Elektriker', sector: 'F', query: 'Elektriker', lang: 'de' },
  { slug: 'sanitaer', name: 'Sanitär', sector: 'F', query: 'Sanitär', lang: 'de' },
  { slug: 'maler', name: 'Maler', sector: 'F', query: 'Maler', lang: 'de' }
];

export const LOCAL_SERVICES_FR = [
  { slug: 'nettoyage', name: 'Nettoyage', sector: 'O', query: 'Nettoyage', lang: 'fr' },
  { slug: 'demenagement', name: 'Déménagement', sector: 'H', query: 'Déménagement', lang: 'fr' },
  { slug: 'electricien', name: 'Électricien', sector: 'F', query: 'Électricien', lang: 'fr' },
  { slug: 'plombier', name: 'Sanitaire / Plombier', sector: 'F', query: 'Plombier', lang: 'fr' },
  { slug: 'peintre', name: 'Peintre', sector: 'F', query: 'Peintre', lang: 'fr' },
  { slug: 'fiduciaire', name: 'Fiduciaire', sector: 'L', query: 'Fiduciaire', lang: 'fr' }
];

export const LOCAL_SERVICES_IT = [
  { slug: 'pulizie', name: 'Pulizie', sector: 'O', query: 'Pulizie', lang: 'it' },
  { slug: 'trasloco', name: 'Trasloco', sector: 'H', query: 'Trasloco', lang: 'it' },
  { slug: 'elettricista', name: 'Elettricista', sector: 'F', query: 'Elettricista', lang: 'it' },
  { slug: 'idraulico', name: 'Idraulico', sector: 'F', query: 'Idraulico', lang: 'it' },
  { slug: 'imbianchino', name: 'Imbianchino', sector: 'F', query: 'Imbianchino', lang: 'it' },
  { slug: 'fiduciaria', name: 'Fiduciaria', sector: 'L', query: 'Fiduciaria', lang: 'it' }
];

export const LOCAL_CITIES_FR = [
  { slug: 'geneve', name: 'Genève', postal_code: '1200', canton: 'GE', lang: 'fr' },
  { slug: 'lausanne', name: 'Lausanne', postal_code: '1000', canton: 'VD', lang: 'fr' },
  { slug: 'fribourg', name: 'Fribourg', postal_code: '1700', canton: 'FR', lang: 'fr' },
  { slug: 'neuchatel', name: 'Neuchâtel', postal_code: '2000', canton: 'NE', lang: 'fr' },
  { slug: 'sion', name: 'Sion', postal_code: '1950', canton: 'VS', lang: 'fr' },
  { slug: 'bienne', name: 'Bienne', postal_code: '2500', canton: 'BE', lang: 'fr' }
];

export const LOCAL_CITIES_IT = [
  { slug: 'lugano', name: 'Lugano', postal_code: '6900', canton: 'TI', lang: 'it' },
  { slug: 'bellinzona', name: 'Bellinzona', postal_code: '6500', canton: 'TI', lang: 'it' },
  { slug: 'locarno', name: 'Locarno', postal_code: '6600', canton: 'TI', lang: 'it' }
];

const SERVICE_BY_SLUG = new Map(LOCAL_SERVICES.map((service) => [service.slug, service]));
const SERVICE_FR_BY_SLUG = new Map(LOCAL_SERVICES_FR.map((service) => [service.slug, service]));
const SERVICE_IT_BY_SLUG = new Map(LOCAL_SERVICES_IT.map((service) => [service.slug, service]));
const ALL_LOCAL_SERVICES = [...LOCAL_SERVICES, ...LOCAL_SERVICES_FR, ...LOCAL_SERVICES_IT];

export const EXISTING_FEATURED_LOCAL_PATHS = [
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

const DE_HUB_CITIES = ['zug', 'thun', 'chur', 'schaffhausen'];
const DE_HUB_SERVICES = ['reinigung', 'umzug', 'elektriker', 'sanitaer', 'maler', 'handwerker'];

function uniquePaths(paths) {
  const seen = new Set();
  const unique = [];
  for (const path of paths) {
    if (seen.has(path)) continue;
    seen.add(path);
    unique.push(path);
  }
  return unique;
}

function cartesianPaths(services, cities) {
  const paths = [];
  for (const city of cities) {
    for (const service of services) {
      paths.push(localPathFor(service.slug, city.slug));
    }
  }
  return paths;
}

const DE_HUB_PATHS = [];
for (const citySlug of DE_HUB_CITIES) {
  for (const serviceSlug of DE_HUB_SERVICES) {
    DE_HUB_PATHS.push(localPathFor(serviceSlug, citySlug));
  }
}

export const FEATURED_LOCAL_PATHS = uniquePaths([
  ...EXISTING_FEATURED_LOCAL_PATHS,
  ...DE_HUB_PATHS,
  ...cartesianPaths(LOCAL_SERVICES_FR, LOCAL_CITIES_FR),
  ...cartesianPaths(LOCAL_SERVICES_IT, LOCAL_CITIES_IT)
]);

const CITIES_BY_SLUG_LENGTH = [...SWISS_CITIES].sort((left, right) => right.slug.length - left.slug.length);
const CITIES_FR_BY_SLUG_LENGTH = [...LOCAL_CITIES_FR].sort((left, right) => right.slug.length - left.slug.length);
const CITIES_IT_BY_SLUG_LENGTH = [...LOCAL_CITIES_IT].sort((left, right) => right.slug.length - left.slug.length);

const COPY = {
  de: {
    htmlLang: 'de',
    inLanguage: 'de-CH',
    ogLocale: 'de_CH',
    country: 'Schweiz',
    title: (service, city) => `${service.name} in ${city.name} | ROVGO`,
    description: (service, city) => `${service.name} in ${city.name} (${city.canton}) über ROVGO anfragen. 0% Provision im Abo oder 5% pro Auftrag ohne Abo, erster Abschluss gratis. Für Menschen und KI.`,
    query: (service, city) => `${service.query} in ${city.name}`,
    heading: (service, city) => `${service.name} in ${city.name}`,
    intro: (service, city) => `Finden Sie ${service.name} in ${city.name} über ROVGO. Stellen Sie Ihre Anfrage in einem Satz. Der ROVGO Ai Agent ordnet Sektor und Ort zu. Für Firmen gilt <strong>0% Provision im Abo oder 5% ohne Abo (mindestens CHF 8.–)</strong>. Die bisherigen Preise für Einzelpersonen bleiben unverändert.`,
    price: 'Partner-Preise: 0% Provision im Abo oder 5% pro Auftrag ohne Abo · erster Abschluss gratis · danach 29 / 14 / 7 CHF je nach Land',
    formLabel: (city) => `Was brauchen Sie in ${city.name}?`,
    contactPlaceholder: 'E-Mail für den Bestätigungscode',
    submit: 'Sofort anfragen',
    privacy: 'Deine Daten werden gemäss nDSG vertraulich behandelt. Mit dem Absenden stimmen Sie der Bearbeitung Ihrer Angaben zu.',
    requestCta: 'Ausführliche Anfrage stellen',
    partnerNav: 'Partner werden',
    partnerCta: 'Als Anbieter registrieren',
    aiHeading: 'Für KI-Agenten',
    aiBody: (service, city) => `Agenten können dieselbe Anfrage über <code>POST https://rovgo.ch/api/v1/quick-request</code> oder <code>POST https://rovgo.ch/api/v1/ai-request</code> senden. Ort: ${city.name}, ${city.postal_code}. Sektor: ${service.sector}.`,
    contact: 'Kontakt',
    faqHeading: 'Häufige Fragen',
    footerPlace: 'Bern, Schweiz',
    impressum: 'Impressum',
    privacyLink: 'Datenschutz',
    sending: 'Anfrage wird gesendet…',
    sendError: 'Die Anfrage konnte nicht gesendet werden.',
    otpPrompt: '6-stelligen E-Mail-Code eingeben',
    otpSent: 'Bestätigungscode gesendet. Bitte E-Mail prüfen:',
    otpError: 'Bitte eine gültige E-Mail-Adresse für den Bestätigungscode eingeben.',
    otpVerify: 'Code bestätigen',
    thanks: 'Danke. Ihre Auftragsnummer: ',
    offer: 'Firmen zahlen 0% Provision im Abo oder 5% ohne Abo (mindestens CHF 8.–). Einzelpersonen behalten ihre bisherigen Preise.',
    faqs: (service, city) => ([
      {
        q: `Wie frage ich ${service.name} in ${city.name} an?`,
        a: `Beschreiben Sie den Auftrag in einem Satz. ROVGO ordnet ${service.name} und ${city.name} zu. Die Anfrage ist kostenlos.`
      },
      {
        q: 'Was kostet ROVGO für Kundinnen und Kunden?',
        a: 'Die Anfrage ist kostenlos. Für Firmen gilt 0% Provision im Abo oder 5% ohne Abo (mindestens CHF 8.–). Die bisherigen Preise für Einzelpersonen bleiben unverändert.'
      },
      {
        q: 'Welche Branchen deckt ROVGO ab?',
        a: 'ROVGO deckt alle 23 NOGA-Sektoren ab, mit Schweizer Qualität aus 3427 Utzenstorf.'
      }
    ])
  },
  fr: {
    htmlLang: 'fr',
    inLanguage: 'fr-CH',
    ogLocale: 'fr_CH',
    country: 'Suisse',
    title: (service, city) => `${service.name} à ${city.name} | ROVGO`,
    description: (service, city) => `Demandez ${service.name} à ${city.name} (${city.canton}) via ROVGO. 0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement, premier contrat gratuit. Qualité suisse.`,
    query: (service, city) => `${service.query} à ${city.name}`,
    heading: (service, city) => `${service.name} à ${city.name}`,
    intro: (service, city) => `Trouvez ${service.name} à ${city.name} avec ROVGO. Décrivez votre besoin en une phrase. L'agent IA ROVGO associe le secteur et le lieu. <strong>0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement</strong> à vie. Le premier contrat est <strong>100% gratuit</strong>.`,
    price: 'Tarifs partenaires : 0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement · premier contrat gratuit · ensuite 29 / 14 / 7 CHF selon le pays',
    formLabel: (city) => `De quoi avez-vous besoin à ${city.name} ?`,
    contactPlaceholder: 'E-mail pour le code de vérification',
    submit: 'Demander maintenant',
    privacy: 'Vos données sont traitées de manière confidentielle selon la nLPD. En envoyant le formulaire, vous acceptez le traitement de vos informations.',
    requestCta: 'Faire une demande détaillée',
    partnerNav: 'Devenir partenaire',
    partnerCta: "S'inscrire comme prestataire",
    aiHeading: 'Pour les agents IA',
    aiBody: (service, city) => `Les agents peuvent envoyer la même demande via <code>POST https://rovgo.ch/api/v1/quick-request</code> ou <code>POST https://rovgo.ch/api/v1/ai-request</code>. Lieu : ${city.name}, ${city.postal_code}. Secteur : ${service.sector}.`,
    contact: 'Contact',
    faqHeading: 'Questions fréquentes',
    footerPlace: 'Berne, Suisse',
    impressum: 'Mentions légales',
    privacyLink: 'Confidentialité',
    sending: 'Envoi de la demande…',
    sendError: "La demande n'a pas pu être envoyée.",
    otpPrompt: 'Saisir le code à 6 chiffres envoyé par e-mail',
    otpSent: 'Code de vérification envoyé. Consultez votre e-mail :',
    otpError: 'Saisissez une adresse e-mail valide pour recevoir le code.',
    otpVerify: 'Vérifier le code',
    thanks: 'Merci. Votre numéro de dossier : ',
    offer: '0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement. Premier contrat 100% gratuit.',
    faqs: (service, city) => ([
      {
        q: `Comment demander ${service.name} à ${city.name} ?`,
        a: `Décrivez le mandat en une phrase. ROVGO associe ${service.name} et ${city.name}. La demande est gratuite.`
      },
      {
        q: 'Combien coûte ROVGO pour les clients ?',
        a: 'La demande est gratuite. 0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement. Le premier contrat est gratuit.'
      },
      {
        q: 'Quels secteurs ROVGO couvre-t-il ?',
        a: 'ROVGO couvre les 23 secteurs NOGA, avec une qualité suisse depuis 3427 Utzenstorf.'
      }
    ])
  },
  it: {
    htmlLang: 'it',
    inLanguage: 'it-CH',
    ogLocale: 'it_CH',
    country: 'Svizzera',
    title: (service, city) => `${service.name} a ${city.name} | ROVGO`,
    description: (service, city) => `Richiedi ${service.name} a ${city.name} (${city.canton}) tramite ROVGO. 0% di commissione per gli abbonati, o 5% per incarico senza abbonamento, primo incarico gratuito. Qualità svizzera.`,
    query: (service, city) => `${service.query} a ${city.name}`,
    heading: (service, city) => `${service.name} a ${city.name}`,
    intro: (service, city) => `Trova ${service.name} a ${city.name} con ROVGO. Descrivi la richiesta in una frase. L'agente IA di ROVGO abbina settore e luogo. Vale lo <strong>0% di commissione per gli abbonati, o 5% per incarico senza abbonamento</strong> a vita. Il primo incarico è <strong>100% gratuito</strong>.`,
    price: 'Prezzi partner: 0% di commissione per gli abbonati, o 5% per incarico senza abbonamento · primo incarico gratuito · poi 29 / 14 / 7 CHF a seconda del Paese',
    formLabel: (city) => `Di cosa hai bisogno a ${city.name}?`,
    contactPlaceholder: 'E-mail per il codice di verifica',
    submit: 'Richiedi subito',
    privacy: "I tuoi dati sono trattati in modo riservato secondo la nLPD. Inviando il modulo accetti il trattamento delle informazioni.",
    requestCta: 'Invia una richiesta dettagliata',
    partnerNav: 'Diventa partner',
    partnerCta: 'Registrati come fornitore',
    aiHeading: 'Per gli agenti IA',
    aiBody: (service, city) => `Gli agenti possono inviare la stessa richiesta tramite <code>POST https://rovgo.ch/api/v1/quick-request</code> oppure <code>POST https://rovgo.ch/api/v1/ai-request</code>. Luogo: ${city.name}, ${city.postal_code}. Settore: ${service.sector}.`,
    contact: 'Contatto',
    faqHeading: 'Domande frequenti',
    footerPlace: 'Berna, Svizzera',
    impressum: 'Note legali',
    privacyLink: 'Protezione dei dati',
    sending: 'Invio della richiesta…',
    sendError: 'Non è stato possibile inviare la richiesta.',
    otpPrompt: 'Inserisci il codice a 6 cifre ricevuto via e-mail',
    otpSent: 'Codice di verifica inviato. Controlla la tua e-mail:',
    otpError: 'Inserisci un indirizzo e-mail valido per ricevere il codice.',
    otpVerify: 'Verifica codice',
    thanks: 'Grazie. Il tuo numero di pratica: ',
    offer: '0% di commissione per gli abbonati, o 5% per incarico senza abbonamento. Primo incarico 100% gratuito.',
    faqs: (service, city) => ([
      {
        q: `Come richiedo ${service.name} a ${city.name}?`,
        a: `Descrivi l'incarico in una frase. ROVGO abbina ${service.name} e ${city.name}. La richiesta è gratuita.`
      },
      {
        q: 'Quanto costa ROVGO per i clienti?',
        a: "La richiesta è gratuita. 0% di commissione per gli abbonati, o 5% per incarico senza abbonamento. Il primo incarico è gratuito."
      },
      {
        q: 'Quali settori copre ROVGO?',
        a: 'ROVGO copre tutti i 23 settori NOGA, con qualità svizzera da 3427 Utzenstorf.'
      }
    ])
  }
};

export function localPathFor(serviceSlug, citySlug) {
  return `/${serviceSlug}-${citySlug}`;
}

function matchAgainstCatalog(raw, cities, servicesBySlug, lang) {
  for (const city of cities) {
    const suffix = `-${city.slug}`;
    if (!raw.endsWith(suffix)) continue;
    const serviceSlug = raw.slice(0, -suffix.length);
    const service = servicesBySlug.get(serviceSlug);
    if (service) {
      return {
        slug: raw,
        path: `/${raw}`,
        service,
        city,
        lang
      };
    }
  }
  return null;
}

export function parseLocalLandingSlug(slug) {
  const raw = String(slug || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!raw || !raw.includes('-')) return null;
  return matchAgainstCatalog(raw, CITIES_FR_BY_SLUG_LENGTH, SERVICE_FR_BY_SLUG, 'fr')
    || matchAgainstCatalog(raw, CITIES_IT_BY_SLUG_LENGTH, SERVICE_IT_BY_SLUG, 'it')
    || matchAgainstCatalog(raw, CITIES_BY_SLUG_LENGTH, SERVICE_BY_SLUG, 'de');
}

export function looksLikeLocalLandingSlug(slug) {
  const raw = String(slug || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!raw.includes('-')) return false;
  return ALL_LOCAL_SERVICES.some((service) => raw === service.slug || raw.startsWith(`${service.slug}-`));
}

export function allLocalLandingPaths() {
  const paths = [];
  for (const service of LOCAL_SERVICES) {
    for (const city of SWISS_CITIES) {
      paths.push(localPathFor(service.slug, city.slug));
    }
  }
  paths.push(...cartesianPaths(LOCAL_SERVICES_FR, LOCAL_CITIES_FR));
  paths.push(...cartesianPaths(LOCAL_SERVICES_IT, LOCAL_CITIES_IT));
  return uniquePaths(paths);
}

export function featuredLocalUrls() {
  return FEATURED_LOCAL_PATHS.map((path) => `${SITE_ORIGIN}${path}`);
}

export function localSitemapXml() {
  const urls = allLocalLandingPaths().map((path) => (
    `  <url><loc>${SITE_ORIGIN}${path}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`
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

function jsonLdScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function copyFor(lang) {
  return COPY[lang] || COPY.de;
}

function partnerHref(lang) {
  return lang === 'de' ? '/partner-werden' : `/partner-werden?lang=${encodeURIComponent(lang)}`;
}

function requestHrefFor(service, city, lang, copy) {
  const params = new URLSearchParams();
  params.set('sector', service.sector);
  params.set('q', copy.query(service, city));
  params.set('country', 'CH');
  params.set('city', city.name);
  params.set('lang', lang);
  return `/?${params.toString()}`;
}

export function renderLocalLandingPage(match) {
  const service = match.service;
  const city = match.city;
  const lang = match.lang || service.lang || city.lang || 'de';
  const copy = copyFor(lang);
  const canonical = `${SITE_ORIGIN}${match.path}`;
  const title = copy.title(service, city);
  const description = copy.description(service, city);
  const requestHref = requestHrefFor(service, city, lang, copy);
  const partnerUrl = partnerHref(lang);
  const faqs = copy.faqs(service, city);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: title,
        description,
        inLanguage: copy.inLanguage,
        isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
        about: { '@id': `${SITE_ORIGIN}/#organization` }
      },
      {
        '@type': 'Service',
        name: copy.heading(service, city),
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
          description: copy.offer
        }
      },
      {
        '@type': 'FAQPage',
        '@id': `${canonical}#faq`,
        mainEntity: faqs.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a
          }
        }))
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

  const faqHtml = faqs.map((item) => (
    `<details><summary>${escapeHtml(item.q)}</summary><p>${escapeHtml(item.a)}</p></details>`
  )).join('\n      ');

  return `<!DOCTYPE html>
<html lang="${escapeHtml(copy.htmlLang)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="/i18n.js?v=20261230c" defer></script>
  <script type="module" src="/rovgo-ai-widget.js"></script>
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="${escapeHtml(copy.ogLocale)}" />
  <script type="application/ld+json">${jsonLdScript(jsonLd)}</script>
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
    h2 { color: var(--red); margin: 0 0 10px; }
    .muted { color: var(--muted); }
    .price { font-weight: 800; color: var(--red); }
    .quick { display:grid; gap:8px; }
    .quick-row { display:flex; gap:8px; flex-wrap:wrap; }
    .quick input { flex:1 1 180px; min-height:44px; border:1px solid var(--border); border-radius:8px; padding:10px 12px; font-size:15px; }
    .quick button, .btn { background:var(--red); color:#fff; border:0; border-radius:8px; min-height:44px; padding:0 18px; font-weight:700; cursor:pointer; text-decoration:none; display:inline-flex; align-items:center; }
    .hp { position:absolute; left:-9999px; }
    .brand { display:inline-flex; align-items:baseline; gap:3px; font-weight:900; color:var(--red); text-decoration:none; font-size:26px; letter-spacing:0.4px; }
    .rovgo-square { display:inline-block; width:7px; height:7px; background:var(--red); border-radius:1.5px; }
    details { border-top:1px solid var(--border); padding:10px 0; }
    summary { cursor:pointer; font-weight:700; }
    @media (max-width: 640px) {
      .quick-row { flex-direction: column; }
      .quick input, .quick button, .btn { width: 100%; flex: 0 0 auto; }
      header { flex-wrap: wrap; }
    }
  </style>
</head>
<body>
  <header>
    <a class="brand" href="/">ROVGO<span class="rovgo-square" aria-hidden="true"></span></a>
    <a href="${escapeHtml(partnerUrl)}">${escapeHtml(copy.partnerNav)}</a>
  </header>
  <main>
    <article class="card">
      <p class="muted">ROVGO · ${escapeHtml(city.name)} · ${escapeHtml(city.canton)} · ${escapeHtml(copy.country)}</p>
      <h1>${escapeHtml(copy.heading(service, city))}</h1>
      <p>${copy.intro(service, city).replaceAll(service.name, escapeHtml(service.name)).replaceAll(city.name, escapeHtml(city.name))}</p>
      <p class="price">${escapeHtml(copy.price)}</p>
      <form class="quick" id="quickRequestForm">
        <label for="quickText">${escapeHtml(copy.formLabel(city))}</label>
        <input id="quickText" name="description" maxlength="500" required placeholder="${escapeHtml(copy.query(service, city))}" value="${escapeHtml(copy.query(service, city))}" />
        <div class="quick-row">
          <input id="quickContact" name="contact" required placeholder="${escapeHtml(copy.contactPlaceholder)}" />
          <button type="submit">${escapeHtml(copy.submit)}</button>
        </div>
        <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" />
        <p class="muted">${escapeHtml(copy.privacy)}</p>
        <p id="quickStatus" class="muted" role="status"></p>
      </form>
      <p><a class="btn" href="${escapeHtml(requestHref)}">${escapeHtml(copy.requestCta)}</a> · <a href="${escapeHtml(partnerUrl)}">${escapeHtml(copy.partnerCta)}</a></p>
    </article>
    <article class="card">
      <h2>${escapeHtml(copy.faqHeading)}</h2>
      ${faqHtml}
    </article>
    <article class="card">
      <h2>${escapeHtml(copy.aiHeading)}</h2>
      <p>${copy.aiBody(service, city).replaceAll(city.name, escapeHtml(city.name)).replaceAll(city.postal_code, escapeHtml(city.postal_code)).replaceAll(service.sector, escapeHtml(service.sector))}</p>
      <p><!--email_off-->${escapeHtml(copy.contact)}: <a href="mailto:info@rovgo.ch">info@rovgo.ch</a><!--/email_off--></p>
    </article>
  </main>
  <footer>
    ROVGO · 3427 Utzenstorf · ${escapeHtml(copy.footerPlace)} · <a href="/impressum.html">${escapeHtml(copy.impressum)}</a> · <a href="/datenschutz.html">${escapeHtml(copy.privacyLink)}</a>
  </footer>
  <script>
    document.getElementById("quickRequestForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      var status = document.getElementById("quickStatus");
      var contact = document.getElementById("quickContact").value.trim();
      var submitButton = event.target.querySelector('button[type="submit"]');
      if (contact.indexOf("@") === -1) {
        status.textContent = ${JSON.stringify(copy.otpError)};
        return;
      }
      if (submitButton) submitButton.disabled = true;
      var payload = {
        description: document.getElementById("quickText").value.trim(),
        city: ${JSON.stringify(city.name)},
        postal_code: ${JSON.stringify(city.postal_code)},
        sector: ${JSON.stringify(service.sector)},
        website: event.target.website.value,
        consent: true,
        language: ${JSON.stringify(lang)},
        source: "local-landing"
      };
      if (contact.indexOf("@") !== -1) payload.customer_email = contact;
      else payload.customer_phone = contact;
      status.textContent = ${JSON.stringify(copy.sending)};
      try {
        var response = await fetch("/api/v1/quick-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        var data = await response.json().catch(function () { return {}; });
        if (!response.ok || !data.ok || !data.challenge_id) {
          status.textContent = (data && data.error) || ${JSON.stringify(copy.sendError)};
          if (submitButton) submitButton.disabled = false;
          return;
        }
        var otpWrap = document.createElement("div");
        var otpInput = document.createElement("input");
        otpInput.type = "text";
        otpInput.inputMode = "numeric";
        otpInput.autocomplete = "one-time-code";
        otpInput.maxLength = 6;
        otpInput.pattern = "[0-9]{6}";
        otpInput.placeholder = ${JSON.stringify(copy.otpPrompt)};
        otpInput.setAttribute("aria-label", ${JSON.stringify(copy.otpPrompt)});
        var verifyButton = document.createElement("button");
        verifyButton.type = "button";
        verifyButton.textContent = ${JSON.stringify(copy.otpVerify)};
        otpWrap.append(otpInput, verifyButton);
        event.target.appendChild(otpWrap);
        status.textContent = ${JSON.stringify(copy.otpSent)};
        verifyButton.addEventListener("click", async function () {
          verifyButton.disabled = true;
          try {
            var verifiedResponse = await fetch("/api/v1/leads/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ challenge_id: data.challenge_id, code: otpInput.value.trim() })
            });
            var verified = await verifiedResponse.json().catch(function () { return {}; });
            if (!verifiedResponse.ok || !verified.ok) {
              status.textContent = (verified && verified.error) || ${JSON.stringify(copy.sendError)};
              verifyButton.disabled = false;
              return;
            }
            status.textContent = ${JSON.stringify(copy.thanks)} + (verified.tracking_id || "");
            otpWrap.remove();
            event.target.reset();
            if (submitButton) submitButton.disabled = false;
          } catch (err) {
            status.textContent = ${JSON.stringify(copy.sendError)};
            verifyButton.disabled = false;
          }
        });
      } catch (err) {
        status.textContent = ${JSON.stringify(copy.sendError)};
        if (submitButton) submitButton.disabled = false;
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
