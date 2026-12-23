import { SECTORS, asTrimmedString, resolveSector } from './platform.js';
import { resolveSwissPlace } from './swiss-places.js';

const SECTOR_KEYWORDS = {
  A: ['landwirt', 'bauer', 'bauernhof', 'ackerbau', 'forst', 'fischerei', 'gaertner', 'gärtner', 'garten', 'gartenbau', 'landschaft'],
  B: ['bergbau', 'steinbruch', 'mine', 'kieswerk'],
  C: ['produktion', 'herstellung', 'fabrik', 'industrie', 'schreiner', 'tischler', 'metallbau', 'schlosser'],
  D: ['energie', 'strom', 'elektrizitaet', 'elektrizität', 'solar', 'photovoltaik', 'waermepumpe', 'wärmepumpe'],
  E: ['abwasser', 'klaeranlage', 'kläranlage', 'entsorgung', 'recycling', 'kehricht', 'muell', 'müll'],
  F: ['klempner', 'sanitaer', 'sanitär', 'installateur', 'elektriker', 'dachdecker', 'maurer', 'maler', 'gipser', 'heizung', 'handwerk', 'handwerker', 'umbau', 'renovation', 'architekt', 'bauunternehmer', 'klima'],
  G: ['handel', 'laden', 'shop', 'einzelhandel', 'verkauf'],
  H: ['transport', 'umzug', 'zuegel', 'zügel', 'zuegeln', 'zügeln', 'logistik', 'lager', 'kurier', 'spedition'],
  I: ['restaurant', 'hotel', 'gastronomie', 'catering', 'koch'],
  J: ['verlag', 'medien', 'journalist', 'podcast', 'content'],
  K: ['software', 'informatik', 'it-support', 'it support', 'webdesign', 'website', 'webseite', 'app', 'programmier', 'cyber', 'cloud'],
  L: ['bank', 'versicherung', 'finanz', 'buchhaltung', 'steuer', 'treuhand', 'krankenkasse'],
  M: ['immobilie', 'immobilien', 'wohnung', 'miete', 'makler', 'liegenschaft'],
  N: ['beratung', 'ingenieur', 'anwalt', 'anwaeltin', 'anwältin', 'recht', 'uebersetzer', 'übersetzer', 'marketing'],
  O: ['reinigung', 'putzen', 'putzfirma', 'wohnungsreinigung', 'facility', 'sicherheit'],
  P: ['verwaltung', 'behoerde', 'behörde', 'gemeinde'],
  Q: ['schule', 'unterricht', 'nachhilfe', 'lehrer', 'kurs', 'ausbildung'],
  R: ['arzt', 'zahnarzt', 'pflege', 'therapie', 'apotheke', 'spital', 'gesundheit', 'physio'],
  S: ['kunst', 'sport', 'musik', 'fitness', 'museum', 'theater', 'trainer'],
  T: ['coiffeur', 'friseur', 'kosmetik', 'waescherei', 'wäscherei', 'reparatur', 'garage', 'autowerkstatt'],
  U: ['haushaltshilfe', 'hauspersonal', 'nanny', 'babysitter', 'putzfrau', 'haushaelterin'],
  V: ['botschaft', 'diplomat']
};

function fold(value) {
  return asTrimmedString(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function scoreSector(text) {
  const haystack = fold(text);
  let best = { key: '', score: 0, matched: '' };
  for (const [key, keywords] of Object.entries(SECTOR_KEYWORDS)) {
    for (const keyword of keywords) {
      const needle = fold(keyword);
      if (!needle) continue;
      if (haystack.includes(needle) && needle.length > best.score) {
        best = { key, score: needle.length, matched: keyword };
      }
    }
  }
  if (best.key) {
    const sector = SECTORS.find((item) => item.key === best.key);
    return {
      sector: best.key,
      sector_name: sector ? sector.name : best.key,
      confidence: best.score >= 5 ? 'high' : 'medium',
      matched: best.matched
    };
  }

  const tokens = haystack.split(/[^a-z0-9]+/).filter(Boolean);
  for (const token of tokens) {
    const resolved = resolveSector(token);
    if (resolved && SECTORS.some((item) => item.key === resolved.key) && token.length >= 2) {
      return {
        sector: resolved.key,
        sector_name: resolved.name,
        confidence: 'medium',
        matched: token
      };
    }
  }

  return {
    sector: 'ROVGO',
    sector_name: 'Sonstiges & Individuelle Projekte',
    confidence: 'low',
    matched: ''
  };
}

export function classifyRequestText(text, hints = {}) {
  const description = asTrimmedString(text);
  const hintedSector = hints.sector ? resolveSector(hints.sector) : null;
  const sectorGuess = hintedSector && SECTORS.some((item) => item.key === hintedSector.key)
    ? {
      sector: hintedSector.key,
      sector_name: hintedSector.name,
      confidence: 'high',
      matched: hintedSector.key
    }
    : scoreSector(description);

  const place = resolveSwissPlace({
    city: hints.city,
    postal_code: hints.postal_code,
    text: description
  });

  const uncertain = sectorGuess.confidence === 'low' || place.confidence === 'low';
  return {
    sector: sectorGuess.sector,
    sector_name: sectorGuess.sector_name,
    sector_confidence: sectorGuess.confidence,
    city: place.city,
    postal_code: place.postal_code,
    canton: place.canton,
    city_confidence: place.confidence,
    uncertain,
    fallback: uncertain
  };
}
