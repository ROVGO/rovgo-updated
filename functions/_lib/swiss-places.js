import { asTrimmedString } from './platform.js';

export const SWISS_CITIES = [
  { slug: 'zuerich', name: 'Zürich', postal_code: '8000', canton: 'ZH', aliases: ['zurich', 'zuerich', 'zürich'] },
  { slug: 'bern', name: 'Bern', postal_code: '3000', canton: 'BE', aliases: ['berne'] },
  { slug: 'basel', name: 'Basel', postal_code: '4000', canton: 'BS', aliases: ['bale'] },
  { slug: 'genf', name: 'Genf', postal_code: '1200', canton: 'GE', aliases: ['geneve', 'geneva', 'genève'] },
  { slug: 'lausanne', name: 'Lausanne', postal_code: '1000', canton: 'VD', aliases: [] },
  { slug: 'luzern', name: 'Luzern', postal_code: '6000', canton: 'LU', aliases: ['lucerne'] },
  { slug: 'st-gallen', name: 'St. Gallen', postal_code: '9000', canton: 'SG', aliases: ['st gallen', 'sankt gallen', 'saint gallen'] },
  { slug: 'winterthur', name: 'Winterthur', postal_code: '8400', canton: 'ZH', aliases: [] },
  { slug: 'lugano', name: 'Lugano', postal_code: '6900', canton: 'TI', aliases: [] },
  { slug: 'biel', name: 'Biel', postal_code: '2500', canton: 'BE', aliases: ['bienne'] },
  { slug: 'thun', name: 'Thun', postal_code: '3600', canton: 'BE', aliases: ['thoune'] },
  { slug: 'koeniz', name: 'Köniz', postal_code: '3098', canton: 'BE', aliases: ['koeniz', 'köniz'] },
  { slug: 'schaffhausen', name: 'Schaffhausen', postal_code: '8200', canton: 'SH', aliases: [] },
  { slug: 'fribourg', name: 'Fribourg', postal_code: '1700', canton: 'FR', aliases: ['freiburg'] },
  { slug: 'chur', name: 'Chur', postal_code: '7000', canton: 'GR', aliases: ['coira'] },
  { slug: 'neuenburg', name: 'Neuenburg', postal_code: '2000', canton: 'NE', aliases: ['neuchatel', 'neuchâtel'] },
  { slug: 'zug', name: 'Zug', postal_code: '6300', canton: 'ZG', aliases: [] },
  { slug: 'solothurn', name: 'Solothurn', postal_code: '4500', canton: 'SO', aliases: ['soleure'] },
  { slug: 'utzenstorf', name: 'Utzenstorf', postal_code: '3427', canton: 'BE', aliases: [] },
  { slug: 'burgdorf', name: 'Burgdorf', postal_code: '3400', canton: 'BE', aliases: ['berthoud'] },
  { slug: 'aarau', name: 'Aarau', postal_code: '5000', canton: 'AG', aliases: [] },
  { slug: 'frauenfeld', name: 'Frauenfeld', postal_code: '8500', canton: 'TG', aliases: [] },
  { slug: 'schwyz', name: 'Schwyz', postal_code: '6430', canton: 'SZ', aliases: [] },
  { slug: 'sion', name: 'Sion', postal_code: '1950', canton: 'VS', aliases: ['sitten'] },
  { slug: 'bellinzona', name: 'Bellinzona', postal_code: '6500', canton: 'TI', aliases: [] },
  { slug: 'locarno', name: 'Locarno', postal_code: '6600', canton: 'TI', aliases: [] },
  { slug: 'liestal', name: 'Liestal', postal_code: '4410', canton: 'BL', aliases: [] },
  { slug: 'uster', name: 'Uster', postal_code: '8610', canton: 'ZH', aliases: [] },
  { slug: 'langenthal', name: 'Langenthal', postal_code: '4900', canton: 'BE', aliases: [] },
  { slug: 'olten', name: 'Olten', postal_code: '4600', canton: 'SO', aliases: [] },
  { slug: 'baden', name: 'Baden', postal_code: '5400', canton: 'AG', aliases: [] },
  { slug: 'wil', name: 'Wil', postal_code: '9500', canton: 'SG', aliases: [] },
  { slug: 'emmen', name: 'Emmen', postal_code: '6020', canton: 'LU', aliases: [] },
  { slug: 'kriens', name: 'Kriens', postal_code: '6010', canton: 'LU', aliases: [] },
  { slug: 'rapperswil', name: 'Rapperswil', postal_code: '8640', canton: 'SG', aliases: ['rapperswil-jona'] },
  { slug: 'montreux', name: 'Montreux', postal_code: '1820', canton: 'VD', aliases: [] },
  { slug: 'yverdon', name: 'Yverdon-les-Bains', postal_code: '1400', canton: 'VD', aliases: ['yverdon'] },
  { slug: 'delemont', name: 'Delémont', postal_code: '2800', canton: 'JU', aliases: ['delemont', 'delémont'] },
  { slug: 'herisau', name: 'Herisau', postal_code: '9100', canton: 'AR', aliases: [] },
  { slug: 'glarus', name: 'Glarus', postal_code: '8750', canton: 'GL', aliases: [] },
  { slug: 'altdorf', name: 'Altdorf', postal_code: '6460', canton: 'UR', aliases: [] },
  { slug: 'sarnen', name: 'Sarnen', postal_code: '6060', canton: 'OW', aliases: [] },
  { slug: 'stans', name: 'Stans', postal_code: '6370', canton: 'NW', aliases: [] },
  { slug: 'appenzell', name: 'Appenzell', postal_code: '9050', canton: 'AI', aliases: [] }
];

const PLZ_INDEX = (() => {
  const map = new Map();
  for (const city of SWISS_CITIES) {
    map.set(city.postal_code, city);
  }
  map.set('3011', SWISS_CITIES.find((city) => city.slug === 'bern'));
  map.set('8001', SWISS_CITIES.find((city) => city.slug === 'zuerich'));
  map.set('8002', SWISS_CITIES.find((city) => city.slug === 'zuerich'));
  map.set('8003', SWISS_CITIES.find((city) => city.slug === 'zuerich'));
  map.set('8004', SWISS_CITIES.find((city) => city.slug === 'zuerich'));
  map.set('8005', SWISS_CITIES.find((city) => city.slug === 'zuerich'));
  map.set('8006', SWISS_CITIES.find((city) => city.slug === 'zuerich'));
  map.set('8008', SWISS_CITIES.find((city) => city.slug === 'zuerich'));
  return map;
})();

function fold(value) {
  return asTrimmedString(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const CITY_LOOKUP = (() => {
  const entries = [];
  for (const city of SWISS_CITIES) {
    const names = [city.slug, city.name, ...(city.aliases || [])];
    for (const name of names) {
      const folded = fold(name);
      if (folded) entries.push({ folded, city });
    }
  }
  entries.sort((left, right) => right.folded.length - left.folded.length);
  return entries;
})();

export function findCityBySlug(slug) {
  const key = asTrimmedString(slug).toLowerCase();
  return SWISS_CITIES.find((city) => city.slug === key) || null;
}

export function findCityByPostalCode(postalCode) {
  const plz = asTrimmedString(postalCode);
  return PLZ_INDEX.get(plz) || null;
}

export function findCityInText(text) {
  const haystack = ` ${fold(text)} `;
  if (!haystack.trim()) return null;

  const plzMatch = asTrimmedString(text).match(/\b([1-9]\d{3})\b/);
  if (plzMatch) {
    const byPlz = findCityByPostalCode(plzMatch[1]);
    if (byPlz) {
      return { city: byPlz, confidence: 'high', matched: plzMatch[1] };
    }
  }

  for (const entry of CITY_LOOKUP) {
    if (haystack.includes(` ${entry.folded} `)) {
      return { city: entry.city, confidence: 'high', matched: entry.city.name };
    }
  }
  return null;
}

export function resolveSwissPlace({ city, postal_code, text } = {}) {
  const fromPostal = findCityByPostalCode(postal_code);
  if (fromPostal) {
    return {
      city: fromPostal.name,
      postal_code: asTrimmedString(postal_code) || fromPostal.postal_code,
      canton: fromPostal.canton,
      slug: fromPostal.slug,
      confidence: 'high'
    };
  }

  const cityFold = fold(city);
  if (cityFold) {
    const found = CITY_LOOKUP.find((entry) => entry.folded === cityFold);
    if (found) {
      return {
        city: found.city.name,
        postal_code: asTrimmedString(postal_code) || found.city.postal_code,
        canton: found.city.canton,
        slug: found.city.slug,
        confidence: 'high'
      };
    }
  }

  const fromText = findCityInText(text || city || '');
  if (fromText) {
    return {
      city: fromText.city.name,
      postal_code: asTrimmedString(postal_code) || fromText.city.postal_code,
      canton: fromText.city.canton,
      slug: fromText.city.slug,
      confidence: fromText.confidence
    };
  }

  return {
    city: asTrimmedString(city) || 'Switzerland',
    postal_code: asTrimmedString(postal_code),
    canton: '',
    slug: '',
    confidence: 'low'
  };
}
