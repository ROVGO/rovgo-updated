/* ROVGO engine: NOGA/CH-ISCO metadata, UID checks, clean language routes, URL prefill. */
(function (root) {
  "use strict";

  var LANGS = ["de", "en", "fr", "it", "es", "ar", "pt", "tr", "nl", "pl", "ru", "uk", "zh", "ja", "ko", "hi", "sv", "el", "sq", "id"];
  var LANG_SET = {};
  for (var li = 0; li < LANGS.length; li += 1) LANG_SET[LANGS[li]] = true;

  var SECTORS = [
    { key: "A", noga: "A 01-03", isco: "6", slugs: { de: "landwirtschaft", en: "agriculture", fr: "agriculture", it: "agricoltura", es: "agricultura", ar: "agriculture" } },
    { key: "B", noga: "B 05-09", isco: "8", slugs: { de: "bergbau", en: "mining", fr: "mines", it: "estrazione", es: "mineria", ar: "mining" } },
    { key: "C", noga: "C 10-33", isco: "7", slugs: { de: "industrie", en: "industry", fr: "industrie", it: "industria", es: "industria", ar: "industry" } },
    { key: "D", noga: "D 35", isco: "7", slugs: { de: "energie", en: "energy", fr: "energie", it: "energia", es: "energia", ar: "energy" } },
    { key: "E", noga: "E 36-39", isco: "9", slugs: { de: "wasser", en: "water", fr: "eau", it: "acqua", es: "agua", ar: "water" } },
    { key: "F", noga: "F 41-43", isco: "7", slugs: { de: "handwerk", en: "construction", fr: "construction", it: "edilizia", es: "construccion", ar: "construction" } },
    { key: "G", noga: "G 45-47", isco: "5", slugs: { de: "handel", en: "trade", fr: "commerce", it: "commercio", es: "comercio", ar: "trade" } },
    { key: "H", noga: "H 49-53", isco: "8", slugs: { de: "umzug", en: "moving", fr: "demenagement", it: "trasloco", es: "mudanza", ar: "moving" } },
    { key: "I", noga: "I 55-56", isco: "5", slugs: { de: "hotel", en: "hospitality", fr: "hotellerie", it: "ospitalita", es: "hosteleria", ar: "hospitality" } },
    { key: "J", noga: "J 58-63", isco: "2", slugs: { de: "medien", en: "media", fr: "medias", it: "media", es: "medios", ar: "media" } },
    { key: "K", noga: "K 61-63", isco: "2", slugs: { de: "it", en: "it", fr: "it", it: "it", es: "it", ar: "it" } },
    { key: "L", noga: "L 64-66", isco: "2", slugs: { de: "finanz", en: "finance", fr: "finance", it: "finanza", es: "finanzas", ar: "finance" } },
    { key: "M", noga: "M 68", isco: "3", slugs: { de: "immobilien", en: "real-estate", fr: "immobilier", it: "immobiliare", es: "inmobiliaria", ar: "real-estate" } },
    { key: "N", noga: "N 69-75", isco: "2", slugs: { de: "recht", en: "legal", fr: "juridique", it: "legale", es: "legal", ar: "legal" } },
    { key: "O", noga: "O 77-82", isco: "9", slugs: { de: "reinigung", en: "cleaning", fr: "nettoyage", it: "pulizie", es: "limpieza", ar: "cleaning" } },
    { key: "P", noga: "P 84", isco: "4", slugs: { de: "verwaltung", en: "administration", fr: "administration", it: "amministrazione", es: "administracion", ar: "administration" } },
    { key: "Q", noga: "Q 85", isco: "2", slugs: { de: "bildung", en: "education", fr: "education", it: "istruzione", es: "educacion", ar: "education" } },
    { key: "R", noga: "R 86-88", isco: "2", slugs: { de: "gesundheit", en: "health", fr: "sante", it: "salute", es: "salud", ar: "health" } },
    { key: "S", noga: "S 90-93", isco: "3", slugs: { de: "kunst", en: "arts", fr: "arts", it: "arte", es: "arte", ar: "arts" } },
    { key: "T", noga: "T 94-96", isco: "5", slugs: { de: "coiffeur", en: "beauty", fr: "coiffure", it: "parrucchiere", es: "peluqueria", ar: "beauty" } },
    { key: "U", noga: "U 97-98", isco: "9", slugs: { de: "haushalt", en: "household", fr: "menage", it: "domestico", es: "hogar", ar: "household" } },
    { key: "V", noga: "V 99", isco: "2", slugs: { de: "botschaft", en: "embassy", fr: "ambassade", it: "ambasciata", es: "embajada", ar: "embassy" } },
    { key: "ROVGO", noga: "ROVGO", isco: "X", slugs: { de: "sonstiges", en: "other", fr: "autres", it: "altro", es: "otros", ar: "other" } }
  ];

  var SECTOR_BY_KEY = {};
  var SECTOR_BY_SLUG = {};
  for (var si = 0; si < SECTORS.length; si += 1) {
    var sector = SECTORS[si];
    SECTOR_BY_KEY[sector.key] = sector;
    SECTOR_BY_SLUG[sector.key.toLowerCase()] = sector.key;
    var slugLangs = Object.keys(sector.slugs);
    for (var sj = 0; sj < slugLangs.length; sj += 1) {
      SECTOR_BY_SLUG[sector.slugs[slugLangs[sj]]] = sector.key;
    }
  }

  var UID_PATTERN = /^CHE-\d{3}\.\d{3}\.\d{3}(\s?(MWST|IVA|TVA))?$/i;
  var UID_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4];

  function countries() {
    if (root.ROVGO_ENGINE_COUNTRIES && root.ROVGO_ENGINE_COUNTRIES.length) return root.ROVGO_ENGINE_COUNTRIES;
    if (root.ROVGO_COUNTRIES && root.ROVGO_COUNTRIES.length) {
      root.ROVGO_ENGINE_COUNTRIES = root.ROVGO_COUNTRIES;
      return root.ROVGO_ENGINE_COUNTRIES;
    }
    root.ROVGO_ENGINE_COUNTRIES = [{ iso: "CH", de: "Schweiz", en: "Switzerland", dial: "+41", flag: "🇨🇭" }];
    return root.ROVGO_ENGINE_COUNTRIES;
  }

  function resolveSector(raw) {
    var value = String(raw || "").trim();
    if (!value) return "";
    if (typeof root.resolveSectorParam === "function") {
      var fromHome = root.resolveSectorParam(value);
      if (fromHome) return fromHome;
    }
    var compact = value.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (SECTOR_BY_SLUG[value.toLowerCase()]) return SECTOR_BY_SLUG[value.toLowerCase()];
    if (SECTOR_BY_SLUG[compact]) return SECTOR_BY_SLUG[compact];
    if (/^[a-v]$/i.test(value)) return value.toUpperCase();
    if (/^rovgo$/i.test(value)) return "ROVGO";
    return "";
  }

  function uidCheckDigit(digits) {
    var sum = 0;
    for (var i = 0; i < 8; i += 1) sum += Number(digits.charAt(i)) * UID_WEIGHTS[i];
    var mod = sum % 11;
    var check = 11 - mod;
    if (check === 11) check = 0;
    if (check === 10) return -1;
    return check;
  }

  function validateUid(raw) {
    var value = String(raw || "").trim();
    if (!value) return { empty: true, valid: true, formatted: false };
    var formatted = UID_PATTERN.test(value);
    if (!formatted) return { empty: false, valid: false, formatted: false };
    var digits = value.replace(/\D/g, "").slice(0, 9);
    var expected = uidCheckDigit(digits);
    var valid = expected >= 0 && Number(digits.charAt(8)) === expected;
    return { empty: false, valid: valid, formatted: true };
  }

  function parsePath(pathname) {
    var path = String(pathname || "/").replace(/\/+$/, "") || "/";
    if (path === "/herzensprojekt") return { lang: "", sector: "", herzensprojekt: true };
    var parts = path.split("/").filter(Boolean);
    if (!parts.length) return { lang: "", sector: "", herzensprojekt: false };
    var lang = String(parts[0] || "").toLowerCase();
    if (!LANG_SET[lang]) return { lang: "", sector: "", herzensprojekt: false };
    var sector = "";
    if (parts.length >= 3 && (parts[1] === "branche" || parts[1] === "sector")) {
      sector = resolveSector(parts[2]);
    }
    return { lang: lang, sector: sector, herzensprojekt: false };
  }

  function setCanonical(href) {
    var link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.setAttribute("rel", "canonical");
      document.head.appendChild(link);
    }
    link.setAttribute("href", href);
  }

  function applyLanguage(lang) {
    if (!lang || !LANG_SET[lang]) return;
    var button = document.querySelector('.lang-bar button[data-lang="' + lang + '"], #langPopup button[data-lang="' + lang + '"]');
    if (button) button.click();
    else if (typeof root.applyLang === "function") root.applyLang(lang);
    document.documentElement.lang = lang;
    var dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.dir = dir;
    if (document.body) document.body.dir = dir;
  }

  function selectSector(code) {
    if (!code) return;
    if (typeof root.setSelectedSector === "function") root.setSelectedSector(code);
    else {
      var select = document.getElementById("sectorSelect");
      if (select) select.value = code;
    }
  }

  function applyCountry(raw) {
    var value = String(raw || "").trim();
    if (!value) return;
    var iso = "";
    if (typeof root.resolveCountryParam === "function") iso = root.resolveCountryParam(value);
    if (!iso) {
      var needle = value.toLowerCase();
      var list = countries();
      for (var i = 0; i < list.length; i += 1) {
        if (String(list[i].iso).toLowerCase() === needle || String(list[i].de).toLowerCase() === needle || String(list[i].en).toLowerCase() === needle) {
          iso = list[i].iso;
          break;
        }
      }
    }
    if (!iso) return;
    if (typeof root.applyCountrySelection === "function") root.applyCountrySelection(iso);
    var hidden = document.getElementById("countrySelect");
    if (hidden) hidden.value = iso;
  }

  function sanitizeReferralCode(raw) {
    return String(raw || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  }

  function captureReferral() {
    var params;
    try { params = new URLSearchParams(root.location.search); } catch (err) { return ""; }
    var incoming = sanitizeReferralCode(params.get("ref"));
    var stored = "";
    try { stored = sanitizeReferralCode(root.sessionStorage.getItem("rovgo_ref")); } catch (err) {}
    var code = incoming || stored;
    if (incoming) {
      try { root.sessionStorage.setItem("rovgo_ref", incoming); } catch (err) {}
    }
    if (!code) return "";
    var hidden = document.getElementById("rovgoReferredBy");
    if (hidden && !hidden.value) hidden.value = code;
    var partnerField = document.getElementById("referred_by");
    if (partnerField && !partnerField.value) partnerField.value = code;
    return code;
  }

  function attachReferralToSignup() {
    var code = "";
    try { code = sanitizeReferralCode(root.sessionStorage.getItem("rovgo_ref")); } catch (err) {}
    if (!code) return;
    var forms = document.querySelectorAll("#mainForm, #partnerForm, form[data-partner-signup]");
    for (var i = 0; i < forms.length; i += 1) {
      (function (form) {
        if (form.getAttribute("data-ref-bound") === "1") return;
        form.setAttribute("data-ref-bound", "1");
        form.addEventListener("submit", function () {
          var field = form.querySelector('[name="referred_by"], [name="ref"]');
          if (field && !field.value) field.value = code;
        }, true);
      })(forms[i]);
    }
  }

  function prefillQuery() {
    var params;
    try { params = new URLSearchParams(root.location.search); } catch (err) { return; }
    var sector = resolveSector(params.get("sector"));
    var query = String(params.get("q") || "").trim();
    var country = String(params.get("country") || "").trim();
    captureReferral();
    if (sector) selectSector(sector);
    if (query) {
      var desc = document.getElementById("descInput");
      if (desc && !desc.value) desc.value = query;
      var quick = document.getElementById("quickRequestText");
      if (quick && !quick.value) quick.value = query;
      var search = document.getElementById("mainSearch");
      if (search && !search.value) search.value = query;
      if (typeof root.ROVGO_runUnifiedSearch === "function") {
        try { root.ROVGO_runUnifiedSearch(query, true); } catch (err) {}
      }
    }
    if (country) applyCountry(country);
  }

  function attachNogaMetadata() {
    var cards = document.querySelectorAll("[data-noga]");
    for (var i = 0; i < cards.length; i += 1) {
      var key = cards[i].getAttribute("data-noga");
      var meta = SECTOR_BY_KEY[key];
      if (!meta) continue;
      cards[i].setAttribute("data-noga-2025", meta.noga);
      cards[i].setAttribute("data-ch-isco-19", meta.isco);
    }
    var options = document.querySelectorAll("#sectorSelect option[value], #sector option[value]");
    for (var j = 0; j < options.length; j += 1) {
      var optionKey = options[j].value;
      var optionMeta = SECTOR_BY_KEY[optionKey];
      if (!optionMeta) continue;
      options[j].setAttribute("data-noga-2025", optionMeta.noga);
      options[j].setAttribute("data-ch-isco-19", optionMeta.isco);
    }
  }

  function ensureUidStatus(input) {
    var id = input.getAttribute("data-uid-status-id");
    var status = id ? document.getElementById(id) : null;
    if (status) return status;
    status = document.createElement("span");
    status.className = "uid-format-status";
    status.setAttribute("aria-live", "polite");
    status.style.cssText = "display:block;font-size:12px;margin-top:4px;min-height:16px;";
    id = "uidStatus" + Math.random().toString(36).slice(2, 8);
    status.id = id;
    input.setAttribute("data-uid-status-id", id);
    if (input.parentNode) input.parentNode.appendChild(status);
    return status;
  }

  function paintUid(input) {
    var result = validateUid(input.value);
    var status = ensureUidStatus(input);
    input.removeAttribute("aria-invalid");
    input.style.borderColor = "";
    if (result.empty) {
      status.textContent = "";
      return result;
    }
    if (result.valid) {
      status.textContent = "UID gültig";
      status.style.color = "#157347";
      input.style.borderColor = "#157347";
      return result;
    }
    status.textContent = "UID Format: CHE-123.456.789";
    status.style.color = "#b42318";
    input.style.borderColor = "#b42318";
    input.setAttribute("aria-invalid", "true");
    return result;
  }

  function attachUidValidation() {
    var inputs = document.querySelectorAll('input[name="uid"], input[name="uidNumber"], input[data-uid], #uidInput, #partnerUid');
    for (var i = 0; i < inputs.length; i += 1) {
      (function (input) {
        if (input.getAttribute("data-uid-bound") === "1") return;
        input.setAttribute("data-uid-bound", "1");
        input.setAttribute("autocomplete", "off");
        input.addEventListener("input", function () { paintUid(input); });
        input.addEventListener("blur", function () { paintUid(input); });
      })(inputs[i]);
    }
  }

  function optionLabel(country, lang) {
    var name = lang === "de" ? country.de : country.en;
    return "🌍 " + country.flag + " " + name;
  }

  function hydrateCountrySelects() {
    var list = countries();
    var lang = (document.documentElement.lang || "de").slice(0, 2);
    var selects = document.querySelectorAll('select[name="country"], select[data-country-select], select[name="dialCode"], select[data-dial-select]');
    for (var i = 0; i < selects.length; i += 1) {
      var select = selects[i];
      var current = select.value || "CH";
      var isDial = select.name === "dialCode" || select.getAttribute("data-dial-select") != null;
      var html = "";
      for (var j = 0; j < list.length; j += 1) {
        var country = list[j];
        var value = isDial ? country.iso : country.iso;
        var label = isDial ? ("🌍 " + country.flag + " " + country.dial) : optionLabel(country, lang);
        html += '<option value="' + value + '"' + (value === current ? " selected" : "") + ">" + label + "</option>";
      }
      if (html) select.innerHTML = html;
      if (current) select.value = current;
    }
  }

  function decorateCountryUi() {
    var labels = document.querySelectorAll('[data-i18n="country"]');
    for (var i = 0; i < labels.length; i += 1) {
      var text = String(labels[i].textContent || "").replace(/^\s*🌍\s*/, "");
      var next = "🌍 " + text;
      if (labels[i].textContent !== next) labels[i].textContent = next;
    }
    var toggles = document.querySelectorAll('#countryCombo .combo-toggle, .combo[data-combo="country"] .combo-toggle');
    for (var j = 0; j < toggles.length; j += 1) {
      var current = String(toggles[j].textContent || "").replace(/^\s*🌍\s*/, "");
      if (toggles[j].textContent !== current) toggles[j].textContent = current;
    }
  }

  function applyRouteState() {
    var route = parsePath(root.location.pathname);
    if (route.lang) {
      applyLanguage(route.lang);
      var canonical = "https://rovgo.ch/" + route.lang + "/";
      if (route.sector) {
        var meta = SECTOR_BY_KEY[route.sector];
        var slug = meta ? meta.slugs[route.lang] || meta.slugs.en : "";
        var branch = route.lang === "de" ? "branche" : "sector";
        if (slug) canonical = "https://rovgo.ch/" + route.lang + "/" + branch + "/" + slug;
        selectSector(route.sector);
      }
      setCanonical(canonical);
    }
    if (route.herzensprojekt) {
      var target = document.getElementById("herzensprojekt");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return route;
  }

  function boot() {
    countries();
    attachNogaMetadata();
    attachUidValidation();
    hydrateCountrySelects();
    applyRouteState();
    prefillQuery();
    attachReferralToSignup();
    decorateCountryUi();
    document.querySelectorAll(".lang-bar button, #langPopup button").forEach(function (button) {
      button.addEventListener("click", function () {
        setTimeout(function () {
          decorateCountryUi();
          hydrateCountrySelects();
        }, 0);
      });
    });
    var countryCombo = document.getElementById("countryCombo");
    if (countryCombo && typeof MutationObserver === "function") {
      var observer = new MutationObserver(function () { decorateCountryUi(); });
      observer.observe(countryCombo, { childList: true, subtree: true, characterData: true });
    }
  }

  var api = {
    LANGS: LANGS,
    SECTORS: SECTORS,
    countries: countries,
    resolveSector: resolveSector,
    validateUid: validateUid,
    parsePath: parsePath,
    captureReferral: captureReferral,
    boot: boot
  };
  root.ROVGO_ENGINE = api;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
