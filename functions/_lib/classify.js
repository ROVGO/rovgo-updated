import { SECTORS, asTrimmedString, resolveSector } from './platform.js';
import { resolveSwissPlace } from './swiss-places.js';

const SECTOR_KEYWORDS = {
  A: ['landwirt', 'bauer', 'bauernhof', 'ackerbau', 'forst', 'fischerei', 'gaertner', 'gärtner', 'garten', 'gartenbau', 'landschaft', 'jardinier', 'giardiniere', 'gardener', 'gardening', 'بستاني', 'حديقة'],
  B: ['bergbau', 'steinbruch', 'mine', 'kieswerk', 'mining', 'quarry', 'miniera', 'تعدين'],
  C: ['produktion', 'herstellung', 'fabrik', 'industrie', 'schreiner', 'tischler', 'metallbau', 'schlosser', 'menuisier', 'falegname', 'carpenter', 'factory', 'نجار', 'مصنع'],
  D: ['energie', 'strom', 'elektrizitaet', 'elektrizität', 'solar', 'photovoltaik', 'waermepumpe', 'wärmepumpe', 'electricite', 'energia', 'electricity', 'طاقة', 'كهرباء'],
  E: ['abwasser', 'klaeranlage', 'kläranlage', 'entsorgung', 'recycling', 'kehricht', 'muell', 'müll', 'dechets', 'rifiuti', 'waste', 'نفايات'],
  F: ['klempner', 'sanitaer', 'sanitär', 'installateur', 'wasserhahn', 'tropft', 'elektriker', 'dachdecker', 'maurer', 'maler', 'gipser', 'heizung', 'handwerk', 'handwerker', 'umbau', 'renovation', 'architekt', 'bauunternehmer', 'klima', 'plombier', 'robinet', 'electricien', 'peintre', 'idraulico', 'elettricista', 'imbianchino', 'plumber', 'electrician', 'painter', 'paint', 'painting', 'streichen', 'anstreichen', 'prise', 'socket', 'outlet', 'سباك', 'صنبور', 'كهربائي', 'دهان', 'طلاء'],
  G: ['handel', 'laden', 'shop', 'einzelhandel', 'verkauf', 'magasin', 'negozio', 'retail', 'متجر'],
  H: ['transport', 'umzug', 'zuegel', 'zügel', 'zuegeln', 'zügeln', 'logistik', 'lager', 'kurier', 'spedition', 'demenagement', 'trasloco', 'moving', 'relocation', 'نقل', 'شحن'],
  I: ['restaurant', 'hotel', 'gastronomie', 'catering', 'koch', 'ristorante', 'albergo', 'مطعم', 'فندق'],
  J: ['verlag', 'medien', 'journalist', 'podcast', 'content', 'medias', 'editoria', 'media', 'إعلام'],
  K: ['software', 'informatik', 'it-support', 'it support', 'webdesign', 'website', 'webseite', 'app', 'programmier', 'cyber', 'cloud', 'informatique', 'informatica', 'developer', 'برمجة', 'موقع'],
  L: ['bank', 'versicherung', 'finanz', 'buchhaltung', 'steuer', 'treuhand', 'fiduciaire', 'fiduciaria', 'krankenkasse', 'assurance', 'assicurazione', 'insurance', 'accounting', 'تأمين', 'محاسبة'],
  M: ['immobilie', 'immobilien', 'wohnung', 'miete', 'makler', 'liegenschaft', 'immobilier', 'appartamento', 'real estate', 'apartment', 'عقار', 'شقة'],
  N: ['beratung', 'ingenieur', 'anwalt', 'anwaeltin', 'anwältin', 'recht', 'uebersetzer', 'übersetzer', 'marketing', 'avocat', 'avvocato', 'lawyer', 'legal', 'محام', 'استشارة'],
  O: ['reinigung', 'putzen', 'putzfirma', 'wohnungsreinigung', 'facility', 'sicherheit', 'nettoyage', 'pulizia', 'pulizie', 'cleaning', 'تنظيف'],
  P: ['verwaltung', 'behoerde', 'behörde', 'gemeinde', 'administration', 'amministrazione', 'government', 'بلدية'],
  Q: ['schule', 'unterricht', 'nachhilfe', 'lehrer', 'kurs', 'ausbildung', 'ecole', 'scuola', 'school', 'teacher', 'تعليم', 'مدرسة'],
  R: ['arzt', 'zahnarzt', 'pflege', 'therapie', 'apotheke', 'spital', 'gesundheit', 'physio', 'medecin', 'medico', 'doctor', 'dentist', 'طبيب', 'صحة'],
  S: ['kunst', 'sport', 'musik', 'fitness', 'museum', 'theater', 'trainer', 'musique', 'musica', 'music', 'رياضة'],
  T: ['coiffeur', 'friseur', 'kosmetik', 'waescherei', 'wäscherei', 'reparatur', 'garage', 'autowerkstatt', 'parrucchiere', 'hairdresser', 'repair', 'حلاق', 'إصلاح'],
  U: ['haushaltshilfe', 'hauspersonal', 'nanny', 'babysitter', 'putzfrau', 'haushaelterin', 'nounou', 'babysitter', 'housekeeper', 'مربية'],
  V: ['botschaft', 'diplomat', 'ambassade', 'ambasciata', 'embassy', 'سفارة']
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
