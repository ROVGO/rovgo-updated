/* Official Swiss SBFI EFZ / EBA professions, mapped to NOGA 2025 sectors.
 * Loaded with defer so first paint stays unblocked. Search is local, pre-normalized,
 * umlaut-insensitive, typo-tolerant, and capped at 8 results. */
(function (root) {
  "use strict";

  var PROFESSIONS = [
    { id: "landwirt-efz", noga: "A", cert: "EFZ", title: "Landwirt/in EFZ", synonyms: ["landwirt", "bauer", "farmer", "agriculteur", "agricoltore", "مزارع", "زراعة"] },
    { id: "gemuesegaertner-efz", noga: "A", cert: "EFZ", title: "Gemüsegärtner/in EFZ", synonyms: ["gemuese", "gemüsegärtner", "vegetable gardener", "jardinier", "بستاني"] },
    { id: "gaertner-efz", noga: "A", cert: "EFZ", title: "Gärtner/in EFZ", synonyms: ["gaertner", "gärtner", "gartner", "gardener", "jardinier", "giardiniere", "بستاني", "حدائق"] },
    { id: "forstwart-efz", noga: "A", cert: "EFZ", title: "Forstwart/in EFZ", synonyms: ["forstwart", "foerster", "förster", "forester", "forestier", "حراج"] },
    { id: "florist-efz", noga: "A", cert: "EFZ", title: "Florist/in EFZ", synonyms: ["florist", "blumen", "fleuriste", "fiorista", "بائع زهور"] },
    { id: "agrarpraktiker-eba", noga: "A", cert: "EBA", title: "Agrarpraktiker/in EBA", synonyms: ["agrarpraktiker", "landwirtschaft eba", "farm helper"] },
    { id: "steinmetz-efz", noga: "B", cert: "EFZ", title: "Steinmetz/in EFZ", synonyms: ["steinmetz", "stein", "stonemason", "tailleur de pierre", "حجار"] },
    { id: "baumaschinenmechaniker-efz", noga: "B", cert: "EFZ", title: "Baumaschinenmechaniker/in EFZ", synonyms: ["baumaschinen", "bagger", "construction machinery"] },
    { id: "schreiner-efz", noga: "C", cert: "EFZ", title: "Schreiner/in EFZ", synonyms: ["schreiner", "tischler", "carpenter", "menuisier", "falegname", "نجار"] },
    { id: "schreinerpraktiker-eba", noga: "C", cert: "EBA", title: "Schreinerpraktiker/in EBA", synonyms: ["schreinerpraktiker", "holz eba"] },
    { id: "polymechaniker-efz", noga: "C", cert: "EFZ", title: "Polymechaniker/in EFZ", synonyms: ["polymechaniker", "mechaniker", "mechanic", "mécanicien"] },
    { id: "produktionsmechaniker-efz", noga: "C", cert: "EFZ", title: "Produktionsmechaniker/in EFZ", synonyms: ["produktionsmechaniker", "produktion", "factory mechanic"] },
    { id: "anlagenfuehrer-efz", noga: "C", cert: "EFZ", title: "Anlagen- und Apparatebauer/in EFZ", synonyms: ["anlagenbauer", "apparatebauer"] },
    { id: "zeichner-efz", noga: "C", cert: "EFZ", title: "Zeichner/in EFZ", synonyms: ["zeichner", "technisches zeichnen", "draftsperson"] },
    { id: "netzelektriker-efz", noga: "D", cert: "EFZ", title: "Netzelektriker/in EFZ", synonyms: ["netzelektriker", "stromnetz", "grid electrician"] },
    { id: "solarinstallateur-efz", noga: "D", cert: "EFZ", title: "Solarinstallateur/in EFZ", synonyms: ["solar", "photovoltaik", "solar installer", " solaire", "طاقة شمسية"] },
    { id: "elektroinstallateur-efz", noga: "F", cert: "EFZ", title: "Elektroinstallateur/in EFZ", synonyms: ["elektriker", "elektroinstallateur", "electrician", "électricien", "elettricista", "electricista", "كهربائي", "كهرباء"] },
    { id: "elektroplaner-efz", noga: "D", cert: "EFZ", title: "Elektroplaner/in EFZ", synonyms: ["elektroplaner", "elektroplanung"] },
    { id: "recyclist-efz", noga: "E", cert: "EFZ", title: "Recyclist/in EFZ", synonyms: ["recyclist", "recycling", "entsorgung", "kehricht", "إعادة تدوير"] },
    { id: "fachmann-betriebsunterhalt-efz", noga: "O", cert: "EFZ", title: "Fachmann/-frau Betriebsunterhalt EFZ", synonyms: ["hauswart", "hauswartung", "betriebsunterhalt", "facility", "concierge", "janitor", "حارس", "صيانة مباني"] },
    { id: "maurer-efz", noga: "F", cert: "EFZ", title: "Maurer/in EFZ", synonyms: ["maurer", "mason", "maçon", "muratore", "بناء", "معلم بناء"] },
    { id: "sanitaerinstallateur-efz", noga: "F", cert: "EFZ", title: "Sanitärinstallateur/in EFZ", synonyms: ["sanitaer", "sanitär", "klempner", "spengler", "wasserhahn", "plumber", "plombier", "robinet", "idraulico", "fontanero", "سباك", "سمكري", "صنبور"] },
    { id: "heizungsinstallateur-efz", noga: "F", cert: "EFZ", title: "Heizungsinstallateur/in EFZ", synonyms: ["heizung", "heizungsinstallateur", "heating", "chauffagiste", "تدفئة"] },
    { id: "maler-efz", noga: "F", cert: "EFZ", title: "Maler/in EFZ", synonyms: ["maler", "painter", "peintre", "imbianchino", "pintor", "دهان", "نقاش"] },
    { id: "gipser-efz", noga: "F", cert: "EFZ", title: "Gipser/in-Trockenbauer/in EFZ", synonyms: ["gipser", "trockenbau", "plasterer", "plâtrier", "جفصين"] },
    { id: "dachdecker-efz", noga: "F", cert: "EFZ", title: "Dachdecker/in EFZ", synonyms: ["dachdecker", "dach", "roofer", "couvreur", "سقف"] },
    { id: "zimmermann-efz", noga: "F", cert: "EFZ", title: "Zimmermann/Zimmerin EFZ", synonyms: ["zimmermann", "zimmerin", "carpenter timber", "charpentier", "نجار سقف"] },
    { id: "plattenleger-efz", noga: "F", cert: "EFZ", title: "Plattenleger/in EFZ", synonyms: ["plattenleger", "fliesen", "tiler", "carreleur", "بلاط"] },
    { id: "strassenbauer-efz", noga: "F", cert: "EFZ", title: "Strassenbauer/in EFZ", synonyms: ["strassenbauer", "tiefbau", "road builder"] },
    { id: "gebaeudetechnikplaner-efz", noga: "F", cert: "EFZ", title: "Gebäudetechnikplaner/in Heizung EFZ", synonyms: ["gebaeudetechnik", "haustechnik", "building services"] },
    { id: "abdichter-efz", noga: "F", cert: "EFZ", title: "Abdichter/in EFZ", synonyms: ["abdichter", "abdichtung", "waterproofing"] },
    { id: "haustechnikpraktiker-eba", noga: "F", cert: "EBA", title: "Haustechnikpraktiker/in EBA", synonyms: ["haustechnikpraktiker", "sanitaer eba"] },
    { id: "malerpraktiker-eba", noga: "F", cert: "EBA", title: "Malerpraktiker/in EBA", synonyms: ["malerpraktiker", "maler eba"] },
    { id: "maurerpraktiker-eba", noga: "F", cert: "EBA", title: "Maurerpraktiker/in EBA", synonyms: ["maurerpraktiker"] },
    { id: "detailhandel-efz", noga: "G", cert: "EFZ", title: "Detailhandelsfachmann/-frau EFZ", synonyms: ["detailhandel", "verkauf", "retail", "commerce", "بائع", "تجارة"] },
    { id: "detailhandel-eba", noga: "G", cert: "EBA", title: "Detailhandelsassistent/in EBA", synonyms: ["detailhandelsassistent", "ladenhilfe"] },
    { id: "pharma-assistent-detail", noga: "G", cert: "EFZ", title: "Drogist/in EFZ", synonyms: ["drogist", "drogerie"] },
    { id: "logistiker-efz", noga: "H", cert: "EFZ", title: "Logistiker/in EFZ", synonyms: ["logistiker", "logistik", "lager", "warehouse", "logistics", "مستودع", "لوجستيات"] },
    { id: "logistiker-eba", noga: "H", cert: "EBA", title: "Logistiker/in EBA", synonyms: ["logistiker eba", "lager eba"] },
    { id: "strassentransport-efz", noga: "H", cert: "EFZ", title: "Strassentransportfachmann/-frau EFZ", synonyms: ["lastwagen", "chauffeur", "transport", "lkw", "truck", "سائق", "نقل"] },
    { id: "fachmann-umzug", noga: "H", cert: "EFZ", title: "Umzug / Transport", synonyms: ["umzug", "zuegeln", "zügeln", "moving", "déménagement", "trasloco", "mudanza", "نقل", "نقل عفش", "شحن"] },
    { id: "kaufmann-ov-efz", noga: "H", cert: "EFZ", title: "Kaufmann/-frau öffentlicher Verkehr EFZ", synonyms: ["oeffentlicher verkehr", "bahn", "bus"] },
    { id: "koch-efz", noga: "I", cert: "EFZ", title: "Koch/Köchin EFZ", synonyms: ["koch", "koechin", "chef", "cuisinier", "cuoco", "طباخ", "شيف"] },
    { id: "kuechenangestellte-eba", noga: "I", cert: "EBA", title: "Küchenangestellte/r EBA", synonyms: ["kueche", "küchenhilfe", "kitchen assistant"] },
    { id: "restauration-efz", noga: "I", cert: "EFZ", title: "Restaurationsfachmann/-frau EFZ", synonyms: ["service", "kellner", "restaurant", "serveur", "مطعم", "نادل"] },
    { id: "restauration-eba", noga: "I", cert: "EBA", title: "Restaurationsangestellte/r EBA", synonyms: ["restauration eba"] },
    { id: "hotel-efz", noga: "I", cert: "EFZ", title: "Hotelfachmann/-frau EFZ", synonyms: ["hotel", "hotelfach", "hôtel", "فندق"] },
    { id: "hotel-eba", noga: "I", cert: "EBA", title: "Hotellerieangestellte/r EBA", synonyms: ["hotellerie eba"] },
    { id: "baecker-efz", noga: "I", cert: "EFZ", title: "Bäcker/in-Konditor/in EFZ", synonyms: ["baecker", "bäcker", "konditor", "baker", "boulanger", "خباز"] },
    { id: "mediamatiker-efz", noga: "J", cert: "EFZ", title: "Mediamatiker/in EFZ", synonyms: ["mediamatiker", "medien", "media"] },
    { id: "interactive-media-efz", noga: "J", cert: "EFZ", title: "Interactive Media Designer/in EFZ", synonyms: ["media designer", "gestaltung", "design"] },
    { id: "informatiker-efz", noga: "K", cert: "EFZ", title: "Informatiker/in EFZ", synonyms: ["informatiker", "informatik", "it", "software", "developer", "informatique", "informatica", "مبرمج", "تقنية", "حاسوب"] },
    { id: "ict-fachmann-efz", noga: "K", cert: "EFZ", title: "ICT-Fachmann/-frau EFZ", synonyms: ["ict", "it-support", "support", "helpdesk"] },
    { id: "entwickler-digital", noga: "K", cert: "EFZ", title: "Entwickler/in digitales Business EFZ", synonyms: ["digital business", "web", "website", "webdesign"] },
    { id: "kaufmann-efz", noga: "L", cert: "EFZ", title: "Kaufmann/-frau EFZ", synonyms: ["kaufmann", "kauffrau", "buero", "office", "employé de commerce", "موظف"] },
    { id: "kaufmann-eba", noga: "L", cert: "EBA", title: "Büroassistent/in EBA", synonyms: ["bueroassistent", "büro", "office assistant"] },
    { id: "treuhand-kaufmann", noga: "L", cert: "EFZ", title: "Kaufmann/-frau EFZ Treuhand", synonyms: ["treuhand", "treuhaender", "fiduciary", "fiduciaire", "buchhaltung", "steuer", "محاسب", "محاسبة"] },
    { id: "versicherung-kaufmann", noga: "L", cert: "EFZ", title: "Kaufmann/-frau EFZ Versicherung", synonyms: ["versicherung", "insurance", "assurance", "تأمين"] },
    { id: "immobilien-kaufmann", noga: "M", cert: "EFZ", title: "Kaufmann/-frau EFZ Immobilien", synonyms: ["immobilien", "makler", "verwaltung", "real estate", "immobilier", "عقار", "شقة"] },
    { id: "fachmann-immobilien", noga: "M", cert: "EFZ", title: "Immobilienbewirtschaftung", synonyms: ["bewirtschaftung", "liegenschaft", "hausverwaltung", "property management"] },
    { id: "laborant-efz", noga: "N", cert: "EFZ", title: "Laborant/in EFZ", synonyms: ["laborant", "labor", "laboratory"] },
    { id: "zeichner-architektur-efz", noga: "N", cert: "EFZ", title: "Zeichner/in EFZ Architektur", synonyms: ["architektur", "architekt", "architect", "معماري"] },
    { id: "geomatiker-efz", noga: "N", cert: "EFZ", title: "Geomatiker/in EFZ", synonyms: ["geomatiker", "vermessung", "surveyor"] },
    { id: "gebaeudereiniger-efz", noga: "O", cert: "EFZ", title: "Gebäudereiniger/in EFZ", synonyms: ["reinigung", "putzen", "gebaeudereiniger", "cleaning", "nettoyage", "pulizia", "تنظيف", "شركة تنظيف"] },
    { id: "unterhaltspraktiker-eba", noga: "O", cert: "EBA", title: "Unterhaltspraktiker/in EBA", synonyms: ["unterhaltspraktiker", "reinigung eba", "hauswart eba"] },
    { id: "fachmann-sicherheit", noga: "O", cert: "EFZ", title: "Fachmann/-frau für Sicherheit und Bewachung", synonyms: ["sicherheit", "bewachung", "security", "حراسة"] },
    { id: "fachmann-gesundheit-efz", noga: "R", cert: "EFZ", title: "Fachfrau/-mann Gesundheit EFZ", synonyms: ["fage", "pflege", "gesundheit", "nurse", "soins", "ممرض", "تمريض", "رعاية"] },
    { id: "ags-eba", noga: "R", cert: "EBA", title: "Assistent/in Gesundheit und Soziales EBA", synonyms: ["ags", "pflegehilfe", "assistant santé"] },
    { id: "fachmann-betreuung-efz", noga: "R", cert: "EFZ", title: "Fachfrau/-mann Betreuung EFZ", synonyms: ["betreuung", "kita", "sozial", "care"] },
    { id: "mpa-efz", noga: "R", cert: "EFZ", title: "Medizinische/r Praxisassistent/in EFZ", synonyms: ["mpa", "praxisassistent", "arztpraxis", "medical assistant"] },
    { id: "dental-efz", noga: "R", cert: "EFZ", title: "Dentalassistent/in EFZ", synonyms: ["dental", "zahnarzt", "dentist", "طبيب أسنان"] },
    { id: "pharma-efz", noga: "R", cert: "EFZ", title: "Pharma-Assistent/in EFZ", synonyms: ["pharma", "apotheke", "pharmacy", "صيدلية"] },
    { id: "fachmann-bewegung", noga: "S", cert: "EFZ", title: "Fachmann/-frau Bewegungs- und Gesundheitsförderung EFZ", synonyms: ["fitness", "sport", "bewegung"] },
    { id: "coiffeur-efz", noga: "T", cert: "EFZ", title: "Coiffeur/Coiffeuse EFZ", synonyms: ["coiffeur", "friseur", "hairdresser", "coiffeuse", "parrucchiere", "حلاق", "كوافير"] },
    { id: "coiffeur-eba", noga: "T", cert: "EBA", title: "Coiffeur/Coiffeuse EBA", synonyms: ["coiffeur eba"] },
    { id: "kosmetiker-efz", noga: "T", cert: "EFZ", title: "Kosmetiker/in EFZ", synonyms: ["kosmetik", "beauty", "esthétique", "تجميل"] },
    { id: "automobil-mechatroniker-efz", noga: "T", cert: "EFZ", title: "Automobil-Mechatroniker/in EFZ", synonyms: ["garage", "mechaniker", "auto", "mechanic", "mécanicien auto", "ميكانيكي", "تصليح سيارات"] },
    { id: "automobil-fachmann-efz", noga: "T", cert: "EFZ", title: "Automobil-Fachmann/-frau EFZ", synonyms: ["automobilfachmann", "autoservice"] },
    { id: "automobil-assistent-eba", noga: "T", cert: "EBA", title: "Automobil-Assistent/in EBA", synonyms: ["automobilassistent"] },
    { id: "hauswirtschaft-efz", noga: "U", cert: "EFZ", title: "Fachfrau/-mann Hauswirtschaft EFZ", synonyms: ["hauswirtschaft", "haushalt", "nanny", "babysitter", "مدبرة منزل"] },
    { id: "hauswirtschaft-eba", noga: "U", cert: "EBA", title: "Hauswirtschaftspraktiker/in EBA", synonyms: ["hauswirtschaft eba", "haushaltshilfe"] },
    { id: "fachmann-info-doku", noga: "P", cert: "EFZ", title: "Fachmann/-frau Information und Dokumentation EFZ", synonyms: ["dokumentation", "archiv", "bibliothek"] },
    { id: "fachmann-betreuung-kinder", noga: "Q", cert: "EFZ", title: "Fachfrau/-mann Betreuung EFZ Kinder", synonyms: ["kinderbetreuung", "nachhilfe", "hort", "مدرس", "تعليم"] },
    { id: "hotel-events", noga: "I", cert: "EFZ", title: "Event / Bankett", synonyms: ["event", "bankett", "catering", "anlass"] },
    { id: "individuelle-projekte", noga: "OTHER", cert: "EFZ", title: "Individuelles Projekt", synonyms: ["sonstiges", "projekt", "individuell", "other", "custom"] }
  ];

  var SECTORS = [
    { noga: "A", official: "Land- und Forstwirtschaft, Fischerei", human: "Landwirtschaft, Garten & Forst", synonyms: ["landwirtschaft", "garten", "gärtner", "agriculture"] },
    { noga: "B", official: "Bergbau und Gewinnung von Steinen und Erden", human: "Bergbau & Rohstoffe", synonyms: ["bergbau", "rohstoffe", "mining"] },
    { noga: "C", official: "Verarbeitendes Gewerbe / Herstellung von Waren", human: "Industrie, Holz & Produktion", synonyms: ["industrie", "schreiner", "produktion"] },
    { noga: "D", official: "Energieversorgung", human: "Energie, Solar & Stromnetz", synonyms: ["energie", "solar", "strom"] },
    { noga: "E", official: "Wasserversorgung; Abwasser- und Abfallentsorgung", human: "Wasser, Recycling & Entsorgung", synonyms: ["recycling", "entsorgung", "wasser"] },
    { noga: "F", official: "Baugewerbe / Bau", human: "Baugewerbe & Handwerk", synonyms: ["bau", "handwerk", "elektriker", "maler", "sanitaer", "construction"] },
    { noga: "G", official: "Handel", human: "Handel & Verkauf", synonyms: ["handel", "verkauf", "retail"] },
    { noga: "H", official: "Verkehr und Lagerei", human: "Umzug, Transport & Logistik", synonyms: ["umzug", "transport", "logistik", "moving"] },
    { noga: "I", official: "Gastgewerbe / Beherbergung und Gastronomie", human: "Gastronomie, Hotel & Events", synonyms: ["gastro", "hotel", "restaurant", "koch"] },
    { noga: "J", official: "Verlagswesen, Rundfunk sowie Medieninhalte", human: "Medien, Design & Publishing", synonyms: ["medien", "design", "verlag"] },
    { noga: "K", official: "Telekommunikation, Softwareentwicklung, IT-Beratung", human: "IT, Software & Telekom", synonyms: ["it", "software", "informatiker", "telekom"] },
    { noga: "L", official: "Finanz- und Versicherungsdienstleistungen", human: "Finanzen, Treuhand & Versicherung", synonyms: ["treuhand", "versicherung", "finanz"] },
    { noga: "M", official: "Grundstücks- und Wohnungswesen", human: "Immobilien & Verwaltung", synonyms: ["immobilien", "makler", "wohnung"] },
    { noga: "N", official: "Wissenschaftliche und technische Dienstleistungen", human: "Beratung, Treuhand & Recht", synonyms: ["beratung", "recht", "anwalt", "architekt"] },
    { noga: "O", official: "Sonstige wirtschaftliche Dienstleistungen", human: "Reinigung & Hauswartung", synonyms: ["reinigung", "hauswart", "cleaning", "تنظيف"] },
    { noga: "P", official: "Öffentliche Verwaltung, Verteidigung; Sozialversicherung", human: "Verwaltung & Sozialversicherung", synonyms: ["verwaltung", "gemeinde"] },
    { noga: "Q", official: "Erziehung und Unterricht", human: "Bildung, Schule & Kurse", synonyms: ["bildung", "schule", "nachhilfe"] },
    { noga: "R", official: "Gesundheits- und Sozialwesen", human: "Gesundheit & Pflege", synonyms: ["gesundheit", "gesundheitswesen", "pflege", "arzt", "health", "healthcare"] },
    { noga: "S", official: "Kunst, Sport und Erholung", human: "Kunst, Sport & Freizeit", synonyms: ["kunst", "sport", "fitness"] },
    { noga: "T", official: "Erbringung von sonstigen Dienstleistungen", human: "Persönliche Services & Alltag", synonyms: ["coiffeur", "garage", "alltag"] },
    { noga: "U", official: "Private Haushalte mit Hauspersonal", human: "Haushalt & Betreuung zu Hause", synonyms: ["haushalt", "nanny"] },
    { noga: "V", official: "Exterritoriale Organisationen", human: "Internationale Organisationen", synonyms: ["botschaft", "uno"] },
    { noga: "OTHER", official: "Sonstiges & Individuelle Projekte", human: "Sonstiges & Individuelle Projekte", synonyms: ["sonstiges", "projekt"] }
  ];

  function foldUmlauts(value) {
    return String(value || "")
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
      .replace(/Ä/g, "ae").replace(/Ö/g, "oe").replace(/Ü/g, "ue")
      .replace(/ß/g, "ss")
      .replace(/à|á|â|ã|å/g, "a")
      .replace(/è|é|ê|ë/g, "e")
      .replace(/ì|í|î|ï/g, "i")
      .replace(/ò|ó|ô|õ/g, "o")
      .replace(/ù|ú|û/g, "u")
      .replace(/ç/g, "c")
      .replace(/ñ/g, "n");
  }

  function normalize(value) {
    var folded = foldUmlauts(value).toLowerCase();
    folded = folded.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
    return folded.replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim();
  }

  function tokens(value) {
    var n = normalize(value);
    return n ? n.split(/\s+/) : [];
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    if (Math.abs(a.length - b.length) > 2) return 99;
    var prev = [];
    var i;
    var j;
    for (j = 0; j <= b.length; j += 1) prev[j] = j;
    for (i = 1; i <= a.length; i += 1) {
      var cur = [i];
      for (j = 1; j <= b.length; j += 1) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      prev = cur;
    }
    return prev[b.length];
  }

  function tokenHits(queryToken, hayToken) {
    if (!queryToken || !hayToken) return 0;
    if (hayToken === queryToken) return 12;
    if (hayToken.indexOf(queryToken) === 0) return 9;
    if (hayToken.indexOf(queryToken) !== -1) return 6;
    if (queryToken.length >= 4 && hayToken.length >= 4 && levenshtein(queryToken, hayToken) <= 1) return 5;
    return 0;
  }

  function scoreAgainst(queryTokens, item) {
    var hayTokens = item.tokens;
    var score = 0;
    var q;
    var h;
    var best;
    for (q = 0; q < queryTokens.length; q += 1) {
      best = 0;
      for (h = 0; h < hayTokens.length; h += 1) {
        best = Math.max(best, tokenHits(queryTokens[q], hayTokens[h]));
        if (best >= 12) break;
      }
      if (!best) {
        if (item.compact.indexOf(queryTokens[q]) !== -1) best = 4;
        else if (queryTokens[q].length >= 6 && item.compact.indexOf(queryTokens[q].slice(0, Math.max(5, queryTokens[q].length - 2))) !== -1) best = 3;
      }
      score += best;
    }
    return score;
  }

  function buildIndex() {
    var items = [];
    var i;
    for (i = 0; i < SECTORS.length; i += 1) {
      var sector = SECTORS[i];
      items.push({
        type: "sector",
        noga: sector.noga === "OTHER" ? "ROVGO" : sector.noga,
        title: sector.human,
        official: sector.official,
        cert: "",
        synonyms: sector.synonyms || [],
        hay: [sector.noga, sector.human, sector.official].concat(sector.synonyms || []).join(" ")
      });
    }
    for (i = 0; i < PROFESSIONS.length; i += 1) {
      var job = PROFESSIONS[i];
      items.push({
        type: "profession",
        noga: job.noga === "OTHER" ? "ROVGO" : job.noga,
        title: job.title,
        official: job.cert,
        cert: job.cert,
        synonyms: job.synonyms || [],
        hay: [job.title, job.cert, job.noga].concat(job.synonyms || []).join(" ")
      });
    }
    for (i = 0; i < items.length; i += 1) {
      items[i].norm = normalize(items[i].hay);
      items[i].tokens = items[i].norm ? items[i].norm.split(/\s+/) : [];
      items[i].compact = items[i].norm.replace(/\s+/g, "");
    }
    return items;
  }

  var INDEX = buildIndex();

  function search(query, options) {
    var opts = options || {};
    var limit = Math.min(Number(opts.limit) || 8, 8);
    var sectorFilter = opts.noga ? String(opts.noga).toUpperCase() : "";
    if (sectorFilter === "OTHER") sectorFilter = "ROVGO";
    var qTokens = tokens(query);
    if (!qTokens.length) return [];
    var scored = [];
    var i;
    for (i = 0; i < INDEX.length; i += 1) {
      var item = INDEX[i];
      if (sectorFilter && item.noga !== sectorFilter && !(sectorFilter === "ROVGO" && item.noga === "ROVGO")) continue;
      if (opts.professionsOnly && item.type !== "profession") continue;
      var score = scoreAgainst(qTokens, item);
      if (score > 0) scored.push({ item: item, score: score + (item.type === "profession" ? 1 : 0) });
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    var out = [];
    var seen = {};
    for (i = 0; i < scored.length && out.length < limit; i += 1) {
      var key = scored[i].item.type + ":" + scored[i].item.title;
      if (seen[key]) continue;
      seen[key] = true;
      out.push(scored[i].item);
    }
    return out;
  }

  function professionsForSector(noga) {
    var code = String(noga || "").toUpperCase();
    if (code === "ROVGO") code = "OTHER";
    return PROFESSIONS.filter(function (job) {
      return !code || job.noga === code;
    });
  }

  var api = {
    PROFESSIONS: PROFESSIONS,
    SECTORS: SECTORS,
    normalize: normalize,
    search: search,
    professionsForSector: professionsForSector,
    TOP_SECTORS: ["F", "O", "H", "K", "M", "N", "R", "I", "T"]
  };

  root.ROVGO_EFZ_EBA = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
