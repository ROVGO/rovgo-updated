import { asTrimmedString } from './platform.js';

export const SWISS_CITIES = [
  { slug: 'zuerich', name: 'Zürich', postal_code: '8000', canton: 'ZH', aliases: ['zurich', 'zuerich', 'zürich'] , lat: 47.3769, lng: 8.5417 },
  { slug: 'bern', name: 'Bern', postal_code: '3000', canton: 'BE', aliases: ['berne'] , lat: 46.948, lng: 7.4474 },
  { slug: 'basel', name: 'Basel', postal_code: '4000', canton: 'BS', aliases: ['bale'] , lat: 47.5596, lng: 7.5886 },
  { slug: 'genf', name: 'Genf', postal_code: '1200', canton: 'GE', aliases: ['geneve', 'geneva', 'genève'] , lat: 46.2044, lng: 6.1432 },
  { slug: 'lausanne', name: 'Lausanne', postal_code: '1000', canton: 'VD', aliases: [] , lat: 46.5197, lng: 6.6323 },
  { slug: 'luzern', name: 'Luzern', postal_code: '6000', canton: 'LU', aliases: ['lucerne'] , lat: 47.0502, lng: 8.3093 },
  { slug: 'st-gallen', name: 'St. Gallen', postal_code: '9000', canton: 'SG', aliases: ['st gallen', 'sankt gallen', 'saint gallen'] , lat: 47.4245, lng: 9.3767 },
  { slug: 'winterthur', name: 'Winterthur', postal_code: '8400', canton: 'ZH', aliases: [] , lat: 47.5, lng: 8.724 },
  { slug: 'lugano', name: 'Lugano', postal_code: '6900', canton: 'TI', aliases: [] , lat: 46.0037, lng: 8.9511 },
  { slug: 'biel', name: 'Biel', postal_code: '2500', canton: 'BE', aliases: ['bienne'] , lat: 47.1368, lng: 7.2468 },
  { slug: 'thun', name: 'Thun', postal_code: '3600', canton: 'BE', aliases: ['thoune'] , lat: 46.758, lng: 7.628 },
  { slug: 'koeniz', name: 'Köniz', postal_code: '3098', canton: 'BE', aliases: ['koeniz', 'köniz'] , lat: 46.9244, lng: 7.4146 },
  { slug: 'schaffhausen', name: 'Schaffhausen', postal_code: '8200', canton: 'SH', aliases: [] , lat: 47.696, lng: 8.6349 },
  { slug: 'fribourg', name: 'Fribourg', postal_code: '1700', canton: 'FR', aliases: ['freiburg'] , lat: 46.8065, lng: 7.162 },
  { slug: 'chur', name: 'Chur', postal_code: '7000', canton: 'GR', aliases: ['coira'] , lat: 46.8508, lng: 9.532 },
  { slug: 'neuenburg', name: 'Neuenburg', postal_code: '2000', canton: 'NE', aliases: ['neuchatel', 'neuchâtel'] , lat: 46.99, lng: 6.9293 },
  { slug: 'zug', name: 'Zug', postal_code: '6300', canton: 'ZG', aliases: [] , lat: 47.1662, lng: 8.5155 },
  { slug: 'solothurn', name: 'Solothurn', postal_code: '4500', canton: 'SO', aliases: ['soleure'] , lat: 47.2088, lng: 7.5323 },
  { slug: 'utzenstorf', name: 'Utzenstorf', postal_code: '3427', canton: 'BE', aliases: [] , lat: 47.1333, lng: 7.55 },
  { slug: 'burgdorf', name: 'Burgdorf', postal_code: '3400', canton: 'BE', aliases: ['berthoud'] , lat: 47.059, lng: 7.6279 },
  { slug: 'aarau', name: 'Aarau', postal_code: '5000', canton: 'AG', aliases: [] , lat: 47.3925, lng: 8.0442 },
  { slug: 'frauenfeld', name: 'Frauenfeld', postal_code: '8500', canton: 'TG', aliases: [] , lat: 47.5576, lng: 8.8989 },
  { slug: 'schwyz', name: 'Schwyz', postal_code: '6430', canton: 'SZ', aliases: [] , lat: 47.0207, lng: 8.6541 },
  { slug: 'sion', name: 'Sion', postal_code: '1950', canton: 'VS', aliases: ['sitten'] , lat: 46.2331, lng: 7.3606 },
  { slug: 'bellinzona', name: 'Bellinzona', postal_code: '6500', canton: 'TI', aliases: [] , lat: 46.1928, lng: 9.017 },
  { slug: 'locarno', name: 'Locarno', postal_code: '6600', canton: 'TI', aliases: [] , lat: 46.1709, lng: 8.7995 },
  { slug: 'liestal', name: 'Liestal', postal_code: '4410', canton: 'BL', aliases: [] , lat: 47.4846, lng: 7.7345 },
  { slug: 'uster', name: 'Uster', postal_code: '8610', canton: 'ZH', aliases: [] , lat: 47.3471, lng: 8.7209 },
  { slug: 'langenthal', name: 'Langenthal', postal_code: '4900', canton: 'BE', aliases: [] , lat: 47.2153, lng: 7.7889 },
  { slug: 'olten', name: 'Olten', postal_code: '4600', canton: 'SO', aliases: [] , lat: 47.35, lng: 7.9033 },
  { slug: 'baden', name: 'Baden', postal_code: '5400', canton: 'AG', aliases: [] , lat: 47.4733, lng: 8.3064 },
  { slug: 'wil', name: 'Wil', postal_code: '9500', canton: 'SG', aliases: [] , lat: 47.4615, lng: 9.0455 },
  { slug: 'emmen', name: 'Emmen', postal_code: '6020', canton: 'LU', aliases: [] , lat: 47.0782, lng: 8.2731 },
  { slug: 'kriens', name: 'Kriens', postal_code: '6010', canton: 'LU', aliases: [] , lat: 47.0344, lng: 8.279 },
  { slug: 'rapperswil', name: 'Rapperswil', postal_code: '8640', canton: 'SG', aliases: ['rapperswil-jona'] , lat: 47.2266, lng: 8.8184 },
  { slug: 'montreux', name: 'Montreux', postal_code: '1820', canton: 'VD', aliases: [] , lat: 46.4312, lng: 6.9107 },
  { slug: 'yverdon', name: 'Yverdon-les-Bains', postal_code: '1400', canton: 'VD', aliases: ['yverdon'] , lat: 46.7785, lng: 6.6412 },
  { slug: 'delemont', name: 'Delémont', postal_code: '2800', canton: 'JU', aliases: ['delemont', 'delémont'] , lat: 47.3649, lng: 7.3445 },
  { slug: 'herisau', name: 'Herisau', postal_code: '9100', canton: 'AR', aliases: [] , lat: 47.3862, lng: 9.2792 },
  { slug: 'glarus', name: 'Glarus', postal_code: '8750', canton: 'GL', aliases: [] , lat: 47.0404, lng: 9.068 },
  { slug: 'altdorf', name: 'Altdorf', postal_code: '6460', canton: 'UR', aliases: [] , lat: 46.8804, lng: 8.6444 },
  { slug: 'sarnen', name: 'Sarnen', postal_code: '6060', canton: 'OW', aliases: [] , lat: 46.8961, lng: 8.2453 },
  { slug: 'stans', name: 'Stans', postal_code: '6370', canton: 'NW', aliases: [] , lat: 46.958, lng: 8.366 },
  { slug: 'appenzell', name: 'Appenzell', postal_code: '9050', canton: 'AI', aliases: [] , lat: 47.331, lng: 9.409 }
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
