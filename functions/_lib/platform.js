export const HQ = 'Koppigenstrasse 13, 3427 Utzenstorf, Kanton Bern, Switzerland';
export const CONTACT_EMAIL = 'info@rovgo.ch';
export const SITE_ORIGIN = 'https://rovgo.ch';
export const TRACKING_START = 10001;

export const LANGUAGES = [
  'de', 'en', 'fr', 'it', 'es', 'ar', 'pt', 'tr', 'nl', 'pl',
  'ru', 'uk', 'zh', 'ja', 'ko', 'hi', 'sv', 'el', 'sq', 'id'
];

export const LANGUAGE_SET = new Set(LANGUAGES);

export const SECTORS = [
  { key: 'A', aliases: ['landwirtschaft', 'agriculture'], name: 'Land- und Forstwirtschaft, Fischerei' },
  { key: 'B', aliases: ['bergbau', 'mining'], name: 'Bergbau und Gewinnung von Steinen und Erden' },
  { key: 'C', aliases: ['industrie', 'industry'], name: 'Verarbeitendes Gewerbe / Herstellung von Waren' },
  { key: 'D', aliases: ['energie', 'energy'], name: 'Energieversorgung' },
  { key: 'E', aliases: ['wasser', 'water'], name: 'Wasserversorgung; Abwasser- und Abfallentsorgung' },
  { key: 'F', aliases: ['handwerk', 'bau', 'construction'], name: 'Baugewerbe / Bau' },
  { key: 'G', aliases: ['handel', 'trade'], name: 'Handel' },
  { key: 'H', aliases: ['umzug', 'transport'], name: 'Verkehr und Lagerei' },
  { key: 'I', aliases: ['hotel', 'gastro'], name: 'Gastgewerbe / Beherbergung und Gastronomie' },
  { key: 'J', aliases: ['medien', 'media'], name: 'Verlagswesen, Rundfunk sowie Medieninhalte' },
  { key: 'K', aliases: ['it', 'software'], name: 'Telekommunikation, Softwareentwicklung, IT-Beratung' },
  { key: 'L', aliases: ['finanz', 'versicherung', 'finance'], name: 'Finanz- und Versicherungsdienstleistungen' },
  { key: 'M', aliases: ['immobilien', 'realestate'], name: 'Grundstücks- und Wohnungswesen' },
  { key: 'N', aliases: ['recht', 'beratung', 'legal'], name: 'Wissenschaftliche und technische Dienstleistungen' },
  { key: 'O', aliases: ['reinigung', 'cleaning'], name: 'Sonstige wirtschaftliche Dienstleistungen' },
  { key: 'P', aliases: ['verwaltung', 'admin'], name: 'Öffentliche Verwaltung, Verteidigung; Sozialversicherung' },
  { key: 'Q', aliases: ['bildung', 'education'], name: 'Erziehung und Unterricht' },
  { key: 'R', aliases: ['gesundheit', 'health'], name: 'Gesundheits- und Sozialwesen' },
  { key: 'S', aliases: ['kunst', 'sport'], name: 'Kunst, Sport und Erholung' },
  { key: 'T', aliases: ['coiffeur', 'beauty'], name: 'Erbringung von sonstigen Dienstleistungen' },
  { key: 'U', aliases: ['haushalt', 'household'], name: 'Private Haushalte mit Hauspersonal' },
  { key: 'V', aliases: ['botschaft', 'embassy'], name: 'Exterritoriale Organisationen' },
  { key: 'ROVGO', aliases: ['sonstiges', 'other', 'individual'], name: 'Sonstiges & Individuelle Projekte' }
];

const SECTOR_LOOKUP = (() => {
  const map = new Map();
  for (const sector of SECTORS) {
    map.set(sector.key.toLowerCase(), sector);
    for (const alias of sector.aliases) {
      map.set(alias.toLowerCase(), sector);
    }
  }
  return map;
})();

export const GEO_PRICING = {
  currency: 'CHF',
  tiers: [
    { id: 'tier1_29chf', price_chf: 29, label: 'Tier 1' },
    { id: 'tier2_14chf', price_chf: 14, label: 'Tier 2' },
    { id: 'tier3_7chf', price_chf: 7, label: 'Tier 3' }
  ]
};

export const STRIPE_PAYMENT_LINKS = {
  29: 'https://buy.stripe.com/00w7sKdmP117eaB5HJ9R601',
  14: 'https://buy.stripe.com/9B6eVc2IbcJP4A17PR9R602',
  7: 'https://buy.stripe.com/fZucN4fuX1172rT4DF9R603'
};

export const SWISS_QR_BILL = {
  iban: 'CH11 8080 8006 7340 0966 3',
  creditor: 'ROVGO, 3427 Utzenstorf, Bern'
};

export const PAYMENT_METHODS = ['Stripe', 'TWINT', 'Swiss QR-Bill'];

export function asTrimmedString(value) {
  if (value === undefined || value === null) return '';
  return String(value).replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

export function sanitizeLimited(value, maxChars, fallback = '') {
  const text = asTrimmedString(value).slice(0, maxChars);
  return text || fallback;
}

export function sanitizeLang(value) {
  const lang = asTrimmedString(value).toLowerCase().slice(0, 8);
  return LANGUAGE_SET.has(lang) ? lang : 'de';
}

export function normalizeRecurrence(value) {
  const raw = asTrimmedString(value).toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (raw === 'weekly' || raw === 'wochentlich' || raw === 'woche' || raw === 'week') return 'weekly';
  if (raw === 'monthly' || raw === 'monatlich' || raw === 'monat' || raw === 'month') return 'monthly';
  if (raw === 'hourly' || raw === 'stundlich' || raw === 'stunde' || raw === 'hour') return 'hourly';
  return 'once';
}

export function resolveSector(value) {
  const raw = asTrimmedString(value);
  if (!raw) return null;
  const found = SECTOR_LOOKUP.get(raw.toLowerCase());
  if (found) return found;
  return { key: raw.slice(0, 80), aliases: [], name: raw.slice(0, 80) };
}

export function isValidEmail(value) {
  const email = asTrimmedString(value).toLowerCase();
  if (email.length < 6 || email.length > 254) return false;
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email);
}

export function isValidPhone(value) {
  const phone = asTrimmedString(value);
  if (!phone) return true;
  if (phone.length < 6 || phone.length > 32) return false;
  return /^[+0-9()[\] .\-\/]{6,32}$/.test(phone);
}

export function trackingUrl(trackingId) {
  return `${SITE_ORIGIN}/?track=${encodeURIComponent(String(trackingId))}`;
}

const REPEAT_CITY_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .'\-]{0,79}$/u;

export const REPEAT_REQUEST_CTA_LABELS = {
  de: 'Ähnliches Projekt erneut anfragen',
  fr: 'Demander un projet similaire',
  it: 'Richiedi un progetto simile',
  en: 'Request a similar project',
  ar: 'اطلب خدمة مشابهة مرة أخرى'
};

export function sanitizeRepeatSector(value) {
  const raw = asTrimmedString(value);
  if (!raw) return '';
  const found = SECTOR_LOOKUP.get(raw.toLowerCase());
  return found ? found.key : '';
}

export function sanitizeRepeatCity(value) {
  const city = sanitizeLimited(value, 80, '');
  if (!city || !REPEAT_CITY_PATTERN.test(city)) return '';
  return city;
}

export function buildRepeatRequestUrl({ sector, city, lang } = {}) {
  const params = new URLSearchParams();
  const safeSector = sanitizeRepeatSector(sector);
  const safeCity = sanitizeRepeatCity(city);
  const safeLang = sanitizeLang(lang);
  if (safeSector) params.set('sector', safeSector);
  if (safeCity) params.set('city', safeCity);
  params.set('lang', safeLang);
  return `${SITE_ORIGIN}/?${params.toString()}`;
}

export function repeatRequestCtaLabel(lang) {
  const safeLang = sanitizeLang(lang);
  return REPEAT_REQUEST_CTA_LABELS[safeLang] || REPEAT_REQUEST_CTA_LABELS.en;
}

export function platformInfo() {
  return {
    platform: 'ROVGO.CH',
    url: SITE_ORIGIN,
    headquarters: HQ,
    contact_email: CONTACT_EMAIL,
    commission: '0% commission with subscription; 5% without subscription (minimum CHF 8)',
    first_deal: null,
    compliance: 'Swiss nDSG / FADP',
    sectors_count: 23,
    sectors: SECTORS.map((sector) => ({
      key: sector.key,
      name: sector.name,
      aliases: sector.aliases
    })),
    languages_count: 20,
    languages: LANGUAGES,
    geo_pricing: GEO_PRICING,
    payment_methods: PAYMENT_METHODS,
    tracking_ids_start_at: TRACKING_START,
    endpoints: {
      home: SITE_ORIGIN + '/',
      mcp: SITE_ORIGIN + '/mcp',
      mcp_discovery: SITE_ORIGIN + '/.well-known/mcp.json',
      ecosystem_verify: SITE_ORIGIN + '/api/v1/ecosystem/verify',
      ai_request: SITE_ORIGIN + '/api/v1/ai-request',
      send_email: SITE_ORIGIN + '/api/send-email',
      deal_match: SITE_ORIGIN + '/api/v1/deals/match',
      geo_match: SITE_ORIGIN + '/api/v1/match',
      stripe_webhook: SITE_ORIGIN + '/api/webhooks/stripe',
      sitemap: SITE_ORIGIN + '/sitemap.xml',
      sitemap_partners: SITE_ORIGIN + '/sitemap-partners.xml',
      llms_txt: SITE_ORIGIN + '/llms.txt',
      openapi: SITE_ORIGIN + '/openapi.json',
      partner_werden: SITE_ORIGIN + '/partner-werden',
      provider_register: SITE_ORIGIN + '/api/v1/providers/register'
    }
  };
}

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, MCP-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Max-Age': '86400'
};

export function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders
    }
  });
}

export function optionsResponse() {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS
  });
}

export async function readJsonBody(request) {
  const contentType = String(request.headers.get('Content-Type') || '').toLowerCase();
  if (contentType.includes('application/json') || contentType.includes('+json') || !contentType) {
    try {
      const body = await request.json();
      if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
      return body;
    } catch {
      return null;
    }
  }
  if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
    try {
      const form = await request.formData();
      const body = {};
      for (const [key, value] of form.entries()) {
        if (typeof value === 'string') body[key] = value;
      }
      return body;
    } catch {
      return null;
    }
  }
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
    return body;
  } catch {
    return null;
  }
}
