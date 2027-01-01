import { classifyRequestText } from './classify.js';
import { asTrimmedString, resolveSector, sanitizeLimited } from './platform.js';

const SECTOR_RANGES = {
  A: { min: 180, max: 1800, unit: 'Auftrag', scope: 'Landwirtschaftliche Arbeiten, Gartenbau und saisonale Einsätze' },
  B: { min: 400, max: 4500, unit: 'Auftrag', scope: 'Abbau, Transport und Materialbereitstellung' },
  C: { min: 250, max: 6000, unit: 'Auftrag', scope: 'Fertigung, Schreinerei, Metallbau und Werkstattarbeiten' },
  D: { min: 300, max: 8000, unit: 'Anlage', scope: 'Energieberatung, Installation und Unterhalt' },
  E: { min: 150, max: 2500, unit: 'Auftrag', scope: 'Entsorgung, Recycling und Unterhaltsreinigung technischer Anlagen' },
  F: { min: 220, max: 7500, unit: 'Auftrag', scope: 'Handwerk, Renovation, Sanitär, Elektro und Ausbau' },
  G: { min: 80, max: 2000, unit: 'Auftrag', scope: 'Handels- und Beschaffungsleistungen' },
  H: { min: 180, max: 3500, unit: 'Umzug / Transport', scope: 'Umzug, Transport, Kurier und Lagerung in der Schweiz' },
  I: { min: 120, max: 4000, unit: 'Anlass', scope: 'Gastronomie, Catering und Beherbergung' },
  J: { min: 200, max: 4500, unit: 'Projekt', scope: 'Medienproduktion, Redaktion und Content' },
  K: { min: 350, max: 9000, unit: 'Projekt', scope: 'IT-Support, Software, Websites und Cloud-Betreuung' },
  L: { min: 180, max: 3500, unit: 'Mandat', scope: 'Finanz-, Versicherungs- und Vorsorgeberatung' },
  M: { min: 250, max: 5000, unit: 'Mandat', scope: 'Immobilienvermittlung, Bewertung und Verwaltung' },
  N: { min: 200, max: 4500, unit: 'Mandat', scope: 'Recht, Beratung, Planung und technische Expertise' },
  O: { min: 90, max: 1800, unit: 'Einsatz', scope: 'Reinigung, Facility Services und betriebliche Unterstützung' },
  P: { min: 150, max: 2500, unit: 'Auftrag', scope: 'Administrative Unterstützung und öffentliche Dienstleistungen' },
  Q: { min: 60, max: 1800, unit: 'Kurs / Monat', scope: 'Unterricht, Nachhilfe und Weiterbildung' },
  R: { min: 90, max: 2200, unit: 'Behandlung / Einsatz', scope: 'Gesundheit, Therapie und Betreuung' },
  S: { min: 80, max: 2500, unit: 'Anlass / Kurs', scope: 'Kunst, Sport, Coaching und Freizeitangebote' },
  T: { min: 45, max: 900, unit: 'Termin', scope: 'Persönliche Dienstleistungen, Coiffure und Reparaturen' },
  U: { min: 35, max: 1200, unit: 'Einsatz', scope: 'Haushaltshilfe und private Unterstützung' },
  V: { min: 150, max: 2500, unit: 'Auftrag', scope: 'Spezialisierte organisatorische Dienstleistungen' },
  ROVGO: { min: 120, max: 4000, unit: 'Projekt', scope: 'Individuelle Projekte mit gemischtem Leistungsumfang' }
};

function regionalFactor(canton, city) {
  const hay = `${asTrimmedString(canton)} ${asTrimmedString(city)}`.toLowerCase();
  if (/\b(zh|zürich|zurich|ge|genève|geneve|bs|basel|zg|zug)\b/.test(hay)) return 1.12;
  if (/\b(be|bern|lu|luzern|sg|st\.? gallen)\b/.test(hay)) return 1.04;
  return 1;
}

export function buildInstantEstimate(input = {}) {
  const description = sanitizeLimited(
    input.description || input.service || input.query || input.q,
    2000,
    ''
  );
  const classified = classifyRequestText(description, {
    sector: input.sector,
    city: input.city,
    postal_code: input.postal_code || input.plz
  });
  const hinted = input.sector ? resolveSector(input.sector) : null;
  const sector = (hinted && hinted.key) || classified.sector || 'ROVGO';
  const range = SECTOR_RANGES[sector] || SECTOR_RANGES.ROVGO;
  const factor = regionalFactor(input.canton || classified.canton, input.city || classified.city);
  const min = Math.round(range.min * factor);
  const max = Math.round(range.max * factor);

  return {
    ok: true,
    binding: false,
    estimate_type: 'non_binding_swiss_market_scope',
    sector,
    sector_name: classified.sector_name,
    city: classified.city || sanitizeLimited(input.city, 80, ''),
    canton: classified.canton || sanitizeLimited(input.canton, 8, ''),
    postal_code: classified.postal_code || sanitizeLimited(input.postal_code, 16, ''),
    scope: range.scope,
    unit: range.unit,
    currency: 'CHF',
    range_chf: { min, max },
    commission: '0% Provision im Abo oder 5% pro Auftrag ohne Abo',
    commission_guarantee: 'ROVGO charges 0% commission for subscribers, or 5% per job without a subscription. The full deal value stays with the provider.',
    disclaimer: 'Unverbindliche Schweizer Marktspanne. Der effektive Preis wird direkt zwischen Auftraggeber und Anbieter vereinbart.',
    submit: {
      mcp_tool: 'create_instant_request',
      website: 'https://rovgo.ch',
      instructions: 'Submit the request with create_instant_request or at https://rovgo.ch to receive an order tracking ID starting at 10001.'
    }
  };
}
