/**
 * ROVGO v7.0 Enterprise Engine
 * Programmatic city SEO, Swiss QR-Bill, live trust pulse, and 20-language UI.
 * Existing v3.0 / v4.0 / v5.0 / v6.0 flows and production settings stay untouched.
 */
(function () {
  "use strict";

  var STYLE_ID = "rovgo-v7-enterprise-styles";
  var TRUST_ID = "rovgo-live-trust-bar";
  var GRID_ID = "rovgo-seo-city-grid";
  var QR_BTN_ID = "rovgo-qr-bill-btn";
  var QR_MODAL_ID = "rovgo-qrbill-modal";
  var ORDERS_KEY = "rovgo_orders";
  var COUNTER_KEY = "rovgo_order_counter";
  var FALLBACK_ORDER_ID = "10001";
  var DEFAULT_CREDITOR = "ROVGO, 3427 Utzenstorf, Bern";
  var IBAN_PENDING_NOTE = "IBAN wird nach Kontoaktivierung eingetragen / IBAN pending";
  var QR_API = "https://api.qrserver.com/v1/create-qr-code/?size=220x220&ecc=M&data=";

  var CITIES = [
    { name: "Zürich", country: "CH" },
    { name: "Bern", country: "CH" },
    { name: "Basel", country: "CH" },
    { name: "Genève", country: "CH" },
    { name: "Lausanne", country: "CH" },
    { name: "Luzern", country: "CH" },
    { name: "St. Gallen", country: "CH" },
    { name: "Winterthur", country: "CH" },
    { name: "Biel/Bienne", country: "CH" },
    { name: "Lugano", country: "CH" },
    { name: "Utzenstorf (BE)", country: "CH" },
    { name: "Solothurn", country: "CH" },
    { name: "Burgdorf", country: "CH" },
    { name: "Berlin", country: "DE" },
    { name: "München", country: "DE" },
    { name: "Wien", country: "AT" },
    { name: "Dubai", country: "AE" },
    { name: "Riyadh", country: "SA" },
    { name: "Cairo", country: "EG" }
  ];
  var FEATURED_CITY_COUNT = 10;

  var SECTOR_CODES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "ROVGO"];

  var FALLBACK_I18N = {
    de: {
      cityGridHeading: "ROVGO. Standorte",
      qrBillBtn: "Swiss QR-Rechnung",
      qrBillPrint: "Drucken / Als PDF speichern",
      qrBillClose: "Schliessen",
      liveTrustPulse: "Swiss Quality (3427 Utzenstorf) • 23 Branchen • 20 Sprachen • 0% Provision im Abo oder 5% pro Auftrag ohne Abo"
    },
    en: {
      cityGridHeading: "ROVGO. Locations",
      qrBillBtn: "Swiss QR-Bill",
      qrBillPrint: "Print / Save as PDF",
      qrBillClose: "Close",
      liveTrustPulse: "Swiss Quality (3427 Utzenstorf) • 23 sectors • 20 languages • 0% commission for subscribers, or 5% per job without a subscription"
    },
    ar: {
      cityGridHeading: "مواقع ROVGO.",
      qrBillBtn: "فاتورة QR السويسرية",
      qrBillPrint: "طباعة / حفظ كملف PDF",
      qrBillClose: "إغلاق",
      liveTrustPulse: "جودة سويسرية (3427 Utzenstorf) • 23 قطاعاً • 20 لغة • 0% عمولة"
    }
  };

  var applyingUi = false;
  var seoState = { city: "", sector: "", sectorTitle: "" };
  var qrModalBound = false;
  var qrModalLastFocus = null;

  function currentLang() {
    return (document.documentElement.lang || document.body.lang || "de").slice(0, 2).toLowerCase();
  }

  function currentDir() {
    return document.documentElement.dir || document.body.dir || (currentLang() === "ar" ? "rtl" : "ltr");
  }

  function packFor(lang) {
    var site = window.ROVGO_I18N || {};
    return site[lang] || site.de || FALLBACK_I18N[lang] || FALLBACK_I18N.de;
  }

  function t(key) {
    var lang = currentLang();
    var pack = packFor(lang);
    var fallback = FALLBACK_I18N[lang] || FALLBACK_I18N.en || FALLBACK_I18N.de;
    return pack[key]
      || (window.ROVGO_I18N && window.ROVGO_I18N.de && window.ROVGO_I18N.de[key])
      || fallback[key]
      || FALLBACK_I18N.de[key]
      || key;
  }

  function readConfig() {
    try {
      if (typeof ROVGO_CONFIG !== "undefined" && ROVGO_CONFIG) return ROVGO_CONFIG;
    } catch (err) {}
    return window.ROVGO_CONFIG || {};
  }

  function sanitizeParam(raw) {
    return String(raw || "").replace(/[<>]/g, "").trim();
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function appendBrandSafeText(el, text) {
    while (el.firstChild) el.removeChild(el.firstChild);
    var source = String(text || "");
    var parts = source.split(/ROVGO\.+/);
    if (parts.length === 1) {
      el.textContent = source;
      return;
    }
    for (var i = 0; i < parts.length; i += 1) {
      var chunk = i === 0 ? parts[i] : parts[i].replace(/^\.+/, "");
      if (chunk) el.appendChild(document.createTextNode(chunk));
      if (i < parts.length - 1) {
        var brand = document.createElement("span");
        brand.className = "rovgo-brand rovgo-brand-text";
        brand.setAttribute("dir", "ltr");
        brand.appendChild(document.createTextNode("ROVGO"));
        var square = document.createElement("span");
        square.className = "rovgo-square";
        square.setAttribute("aria-hidden", "true");
        brand.appendChild(square);
        el.appendChild(brand);
      }
    }
  }

  function resolveSectorCode(raw) {
    var cleaned = sanitizeParam(raw);
    if (!cleaned) return "";
    var upper = cleaned.toUpperCase();
    if (SECTOR_CODES.indexOf(upper) !== -1) return upper;
    if (/^[A-V]$/.test(upper)) return upper;
    if (/^(ROVGO|OTHER|SONSTIGES|CUSTOM)$/i.test(cleaned)) return "ROVGO";
    var langs = Object.keys(window.ROVGO_I18N || {});
    var needle = cleaned.toLowerCase();
    for (var i = 0; i < langs.length; i += 1) {
      var pack = window.ROVGO_I18N[langs[i]] || {};
      for (var s = 0; s < SECTOR_CODES.length; s += 1) {
        var code = SECTOR_CODES[s];
        var title = code === "ROVGO" ? pack.catOther : pack["cat_" + code];
        if (title && String(title).toLowerCase() === needle) return code;
      }
    }
    return "";
  }

  function sectorTitleFor(code) {
    if (!code) return "";
    var pack = packFor(currentLang());
    if (code === "ROVGO") return pack.catOther || "Sonstiges & Individuelle Projekte";
    if (pack["cat_" + code]) return pack["cat_" + code];
    var card = document.querySelector('.card[data-noga="' + code + '"] h3');
    return card ? String(card.textContent || "").trim() : code;
  }

  function setMetaDescription(content) {
    var meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "description");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", content);
  }

  function prefillCityFields(city) {
    if (!city) return;
    var inputs = document.querySelectorAll('input[name="village"], input[name="city"]');
    for (var i = 0; i < inputs.length; i += 1) {
      if (!String(inputs[i].value || "").trim()) inputs[i].value = city;
    }
  }

  function applyCitySeoCopy() {
    if (!seoState.city) return;
    var city = seoState.city;
    var sectorTitle = seoState.sectorTitle || "";
    if (sectorTitle) {
      document.title = "ROVGO. – " + sectorTitle + " in " + city;
      setMetaDescription("ROVGO. vermittelt " + sectorTitle + " in " + city + ". 0% Provision im Abo oder 5% pro Auftrag ohne Abo, 20 Sprachen, Swiss Quality aus 3427 Utzenstorf.");
    } else {
      document.title = "ROVGO. – Dienstleistungen in " + city;
      setMetaDescription("ROVGO. verbindet Kundinnen, Kunden und Anbieter in " + city + ". 0% Provision im Abo oder 5% pro Auftrag ohne Abo, 20 Sprachen, Swiss Quality aus 3427 Utzenstorf.");
    }
  }

  function initProgrammaticCitySEO() {
    var params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch (err) {
      params = null;
    }
    var city = params ? sanitizeParam(params.get("city")) : "";
    var sectorRaw = params ? sanitizeParam(params.get("sector")) : "";
    if (city) {
      var sectorCode = resolveSectorCode(sectorRaw);
      seoState.city = city;
      seoState.sector = sectorCode || sectorRaw;
      seoState.sectorTitle = sectorCode ? sectorTitleFor(sectorCode) : (sectorRaw || "");
      applyCitySeoCopy();
      prefillCityFields(city);
    }
    injectCityGrid();
  }

  function cityHref(city) {
    return "/?city=" + encodeURIComponent(city.name) + "&country=" + encodeURIComponent(city.country);
  }

  function injectCityGrid() {
    var footer = document.querySelector("footer");
    if (!footer || !footer.parentNode) return null;
    var grid = document.getElementById(GRID_ID);
    if (!grid) {
      grid = document.createElement("nav");
      grid.id = GRID_ID;
      grid.setAttribute("aria-label", "Standorte");
      var heading = document.createElement("h2");
      heading.className = "rovgo-city-heading";
      heading.id = "rovgo-city-heading";
      grid.appendChild(heading);
      var list = document.createElement("ul");
      list.className = "rovgo-city-list";
      for (var i = 0; i < CITIES.length; i += 1) {
        var item = document.createElement("li");
        if (i >= FEATURED_CITY_COUNT) item.className = "rovgo-city-extra";
        var link = document.createElement("a");
        link.href = cityHref(CITIES[i]);
        link.textContent = CITIES[i].name;
        item.appendChild(link);
        list.appendChild(item);
      }
      grid.appendChild(list);
      var moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "cities-toggle";
      moreBtn.id = "rovgo-city-more";
      moreBtn.setAttribute("aria-expanded", "false");
      moreBtn.addEventListener("click", function () {
        var open = grid.classList.toggle("is-expanded");
        moreBtn.setAttribute("aria-expanded", open ? "true" : "false");
        moreBtn.textContent = open ? t("fewerCities") : t("moreCities");
      });
      grid.appendChild(moreBtn);
    }
    var hub = document.getElementById("rovgo-referral-hub");
    if (hub && hub.parentNode === footer.parentNode) {
      if (hub.nextElementSibling !== grid) {
        footer.parentNode.insertBefore(grid, hub.nextSibling);
      }
    } else if (grid.nextElementSibling !== footer) {
      footer.parentNode.insertBefore(grid, footer);
    }
    localizeCityGrid();
    return grid;
  }

  function localizeCityGrid() {
    var grid = document.getElementById(GRID_ID);
    if (!grid) return;
    var heading = grid.querySelector(".rovgo-city-heading");
    if (heading) appendBrandSafeText(heading, t("cityGridHeading"));
    grid.setAttribute("dir", currentDir());
    grid.setAttribute("aria-label", "Standorte");
    var moreBtn = document.getElementById("rovgo-city-more");
    if (moreBtn) moreBtn.textContent = grid.classList.contains("is-expanded") ? t("fewerCities") : t("moreCities");
  }

  function latestOrderId() {
    if (window.ROVGO_V6 && typeof window.ROVGO_V6.latestOrderId === "function") {
      try {
        var fromV6 = String(window.ROVGO_V6.latestOrderId() || "").replace(/\D+/g, "");
        if (fromV6) return fromV6;
      } catch (err) {}
    }
    var orders = {};
    try {
      orders = JSON.parse(storageGet(ORDERS_KEY) || "{}") || {};
    } catch (err) {
      orders = {};
    }
    var bestRef = "";
    var bestTime = 0;
    var bestNum = 0;
    Object.keys(orders).forEach(function (key) {
      var order = orders[key] || {};
      if (order.demo) return;
      var ref = String(order.reference || key || "").replace(/\D+/g, "");
      if (!ref) return;
      var num = parseInt(ref, 10);
      if (!Number.isFinite(num)) return;
      var stamp = Date.parse(order.createdAt || "") || 0;
      if (!bestRef || stamp > bestTime || (stamp === bestTime && num > bestNum)) {
        bestRef = String(num);
        bestTime = stamp;
        bestNum = num;
      }
    });
    if (bestRef) return bestRef;
    var counter = parseInt(storageGet(COUNTER_KEY) || "", 10);
    if (Number.isFinite(counter) && counter >= parseInt(FALLBACK_ORDER_ID, 10)) {
      return String(counter);
    }
    return FALLBACK_ORDER_ID;
  }

  function selectedTierAmount() {
    var select = document.getElementById("paymentTierSelect");
    if (!select) return "";
    var value = String(select.value || "");
    if (value === "tier2") return "14.00";
    if (value === "tier3") return "7.00";
    if (value === "tier1") return "29.00";
    return "";
  }

  function detectedGeoAmount() {
    var selected = selectedTierAmount();
    if (selected) return selected;
    var priceEl = document.getElementById("paymentGeoPrice");
    var text = priceEl ? String(priceEl.getAttribute("data-legacy-price") || priceEl.textContent || "") : "";
    var match = text.match(/\b(29|14|7)\b/);
    if (match) return match[1] + ".00";
    var iso = "";
    try {
      var country = document.getElementById("countrySelect");
      iso = country ? String(country.value || "") : "";
    } catch (err) {
      iso = "";
    }
    iso = iso.toUpperCase();
    if (iso === "UK") iso = "GB";
    var tier1 = ["CH", "LI", "US", "NO", "LU", "SG", "DK", "IS", "IE", "AU", "CA", "GB", "DE", "AT", "FR", "NL", "BE", "SE", "FI", "NZ", "AE", "QA", "JP", "IL", "MC", "AD", "SM"];
    var tier2 = ["IT", "ES", "PT", "PL", "CZ", "GR", "TR", "SA", "KW", "BH", "OM", "MX", "BR", "CL", "UY", "CR", "PA", "KR", "TW", "HK", "CN", "MY", "TH", "ZA", "HR", "HU", "RO", "BG", "SK", "SI", "EE", "LV", "LT", "CY", "MT", "RS", "AL", "BA", "ME", "MK", "XK"];
    if (!iso || tier1.indexOf(iso) !== -1) return "29.00";
    if (tier2.indexOf(iso) !== -1) return "14.00";
    return "7.00";
  }

  function normalizeIban(raw) {
    return String(raw || "").replace(/\s+/g, "").toUpperCase();
  }

  function formatIbanDisplay(raw) {
    var compact = normalizeIban(raw);
    if (!compact) return "";
    return compact.replace(/(.{4})/g, "$1 ").trim();
  }

  function isPendingIban(raw) {
    var iban = normalizeIban(raw);
    if (!iban) return true;
    if (iban.indexOf("CH00") === 0) return true;
    if (/PLACEHOLDER|PENDING|XXXX/i.test(iban)) return true;
    return false;
  }

  function creditorName() {
    var cfg = readConfig();
    var name = String(cfg.creditorName || DEFAULT_CREDITOR).trim();
    return name || DEFAULT_CREDITOR;
  }

  function buildSpcPayload(iban, amount, refNum, creditor) {
    var liveIban = isPendingIban(iban) ? "" : normalizeIban(iban);
    var lines = [
      "SPC",
      "0200",
      "1",
      liveIban,
      "S",
      "ROVGO",
      "3427 Utzenstorf",
      "Bern",
      "3427",
      "Utzenstorf",
      "CH",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      amount,
      "CHF",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "NON",
      "",
      "ROVGO Partner Pro " + refNum + " / " + creditor,
      "EPD"
    ];
    return lines.join("\n");
  }

  function qrImageUrl(payload) {
    return QR_API + encodeURIComponent(payload);
  }

  function isSafeQrUrl(url) {
    return /^https:\/\/api\.qrserver\.com\/v1\/create-qr-code\/\?/.test(String(url || ""));
  }

  function setText(el, value) {
    if (el) el.textContent = String(value == null ? "" : value);
  }

  function ensureQrBillModal() {
    var modal = document.getElementById(QR_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = QR_MODAL_ID;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "rovgo-qrbill-title");

    var backdrop = document.createElement("div");
    backdrop.className = "rovgo-qrbill-backdrop rovgo-no-print";
    backdrop.setAttribute("aria-hidden", "true");

    var card = document.createElement("div");
    card.className = "rovgo-qrbill-card";

    var closeX = document.createElement("button");
    closeX.type = "button";
    closeX.className = "rovgo-qrbill-close rovgo-no-print";
    closeX.id = "rovgo-qrbill-close-x";
    closeX.setAttribute("aria-label", t("qrBillClose"));
    closeX.textContent = "✕";

    var swissBar = document.createElement("div");
    swissBar.className = "rovgo-qrbill-swissbar";
    swissBar.setAttribute("aria-hidden", "true");

    var title = document.createElement("h2");
    title.id = "rovgo-qrbill-title";
    title.className = "rovgo-qrbill-title";

    var subtitle = document.createElement("p");
    subtitle.className = "rovgo-qrbill-sub";
    subtitle.id = "rovgo-qrbill-sub";

    var pending = document.createElement("p");
    pending.className = "rovgo-qrbill-pending";
    pending.id = "rovgo-qrbill-pending";
    pending.hidden = true;

    var qr = document.createElement("img");
    qr.className = "rovgo-qrbill-qr";
    qr.id = "rovgo-qrbill-qr";
    qr.width = 220;
    qr.height = 220;
    qr.alt = "Swiss QR-Bill";
    qr.setAttribute("decoding", "async");

    var meta = document.createElement("div");
    meta.className = "rovgo-qrbill-meta";

    function addMetaRow(labelId, valueId, ltr) {
      var row = document.createElement("p");
      row.className = "rovgo-qrbill-row";
      var label = document.createElement("strong");
      label.id = labelId;
      var value = document.createElement("span");
      value.id = valueId;
      if (ltr) value.setAttribute("dir", "ltr");
      row.appendChild(label);
      row.appendChild(document.createTextNode(" "));
      row.appendChild(value);
      meta.appendChild(row);
    }

    addMetaRow("rovgo-qrbill-iban-label", "rovgo-qrbill-iban", true);
    addMetaRow("rovgo-qrbill-creditor-label", "rovgo-qrbill-creditor", false);
    addMetaRow("rovgo-qrbill-ref-label", "rovgo-qrbill-ref", true);
    addMetaRow("rovgo-qrbill-amount-label", "rovgo-qrbill-amount", true);

    var actions = document.createElement("div");
    actions.className = "rovgo-qrbill-actions rovgo-no-print";

    var printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.id = "rovgo-qrbill-print";
    printBtn.className = "rovgo-qrbill-print rovgo-no-print";

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.id = "rovgo-qrbill-close";
    closeBtn.className = "rovgo-qrbill-close-btn rovgo-no-print";

    actions.appendChild(printBtn);
    actions.appendChild(closeBtn);

    card.appendChild(closeX);
    card.appendChild(swissBar);
    card.appendChild(title);
    card.appendChild(subtitle);
    card.appendChild(pending);
    card.appendChild(qr);
    card.appendChild(meta);
    card.appendChild(actions);
    modal.appendChild(backdrop);
    modal.appendChild(card);
    document.body.appendChild(modal);
    bindQrBillModal(modal);
    return modal;
  }

  function bindQrBillModal(modal) {
    if (qrModalBound || !modal) return;
    qrModalBound = true;
    modal.addEventListener("click", function (event) {
      if (event.target === modal || (event.target && event.target.classList && event.target.classList.contains("rovgo-qrbill-backdrop"))) {
        closeSwissQRBillModal();
      }
    });
    var closeX = document.getElementById("rovgo-qrbill-close-x");
    var closeBtn = document.getElementById("rovgo-qrbill-close");
    var printBtn = document.getElementById("rovgo-qrbill-print");
    if (closeX) closeX.addEventListener("click", function (event) {
      event.preventDefault();
      closeSwissQRBillModal();
    });
    if (closeBtn) closeBtn.addEventListener("click", function (event) {
      event.preventDefault();
      closeSwissQRBillModal();
    });
    if (printBtn) printBtn.addEventListener("click", function (event) {
      event.preventDefault();
      window.print();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      var openModal = document.getElementById(QR_MODAL_ID);
      if (!openModal || !openModal.classList.contains("open")) return;
      event.preventDefault();
      event.stopPropagation();
      closeSwissQRBillModal();
    }, true);
  }

  function localizeQrBillModal() {
    var modal = document.getElementById(QR_MODAL_ID);
    if (!modal) return;
    modal.setAttribute("dir", currentDir());
    modal.setAttribute("lang", currentLang());
    var title = document.getElementById("rovgo-qrbill-title");
    if (title) {
      appendBrandSafeText(title, "ROVGO. " + t("qrBillBtn"));
      var cross = document.createElement("span");
      cross.className = "rovgo-qrbill-cross";
      cross.setAttribute("aria-hidden", "true");
      title.insertBefore(cross, title.firstChild);
    }
    setText(document.getElementById("rovgo-qrbill-sub"), "Partner Pro · 0% · 3427 Utzenstorf, Bern");
    setText(document.getElementById("rovgo-qrbill-iban-label"), "IBAN");
    setText(document.getElementById("rovgo-qrbill-creditor-label"), currentLang() === "de" ? "Zahlbar an" : "Payable to");
    setText(document.getElementById("rovgo-qrbill-ref-label"), currentLang() === "de" ? "Referenz" : "Reference");
    setText(document.getElementById("rovgo-qrbill-amount-label"), currentLang() === "de" ? "Betrag" : "Amount");
    var printBtn = document.getElementById("rovgo-qrbill-print");
    var closeBtn = document.getElementById("rovgo-qrbill-close");
    var closeX = document.getElementById("rovgo-qrbill-close-x");
    if (printBtn) printBtn.textContent = t("qrBillPrint");
    if (closeBtn) closeBtn.textContent = t("qrBillClose");
    if (closeX) closeX.setAttribute("aria-label", t("qrBillClose"));
    var iban = document.getElementById("rovgo-qrbill-iban");
    if (iban) iban.setAttribute("dir", "ltr");
  }

  function fillQrBillModal() {
    var cfg = readConfig();
    var ibanRaw = String(cfg.swissIban || "");
    var pending = isPendingIban(ibanRaw);
    var ibanDisplay = pending ? IBAN_PENDING_NOTE : formatIbanDisplay(ibanRaw);
    var creditor = creditorName();
    var amount = detectedGeoAmount();
    var refNum = latestOrderId();
    var payload = buildSpcPayload(ibanRaw, amount, refNum, creditor);
    var qrUrl = qrImageUrl(payload);
    var modal = ensureQrBillModal();
    localizeQrBillModal();
    var pendingEl = document.getElementById("rovgo-qrbill-pending");
    if (pendingEl) {
      pendingEl.hidden = !pending;
      setText(pendingEl, pending ? IBAN_PENDING_NOTE : "");
    }
    var qr = document.getElementById("rovgo-qrbill-qr");
    if (qr && isSafeQrUrl(qrUrl)) {
      qr.src = qrUrl;
      qr.alt = "Swiss QR-Bill " + amount + " CHF";
    }
    setText(document.getElementById("rovgo-qrbill-iban"), ibanDisplay);
    var ibanEl = document.getElementById("rovgo-qrbill-iban");
    if (ibanEl) ibanEl.setAttribute("dir", "ltr");
    setText(document.getElementById("rovgo-qrbill-creditor"), creditor);
    setText(document.getElementById("rovgo-qrbill-ref"), refNum);
    setText(document.getElementById("rovgo-qrbill-amount"), amount + " CHF");
    modal.__rovgoQrPayload = payload;
    modal.__rovgoQrUrl = qrUrl;
    modal.__rovgoQrAmount = amount;
    return modal;
  }

  function closeSwissQRBillModal() {
    var modal = document.getElementById(QR_MODAL_ID);
    if (!modal) return;
    modal.classList.remove("open");
    document.body.classList.remove("rovgo-qrbill-open");
    if (qrModalLastFocus && typeof qrModalLastFocus.focus === "function") {
      try { qrModalLastFocus.focus(); } catch (err) {}
    }
    qrModalLastFocus = null;
  }

  function openSwissQRBillWindow() {
    injectStyles();
    var modal = fillQrBillModal();
    qrModalLastFocus = document.activeElement;
    modal.classList.add("open");
    document.body.classList.add("rovgo-qrbill-open");
    var closeX = document.getElementById("rovgo-qrbill-close-x");
    if (closeX && typeof closeX.focus === "function") {
      try { closeX.focus(); } catch (err) {}
    }
    return modal;
  }

  function bindQrBillButton(btn) {
    if (!btn) return;
    if (btn.getAttribute("type") !== "button") btn.setAttribute("type", "button");
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-controls", QR_MODAL_ID);
    if (btn.getAttribute("data-rovgo-qr-bound") === "1") return;
    btn.setAttribute("data-rovgo-qr-bound", "1");
    btn.addEventListener("click", function (event) {
      event.preventDefault();
      openSwissQRBillWindow();
    });
  }

  function injectSwissQRBillGenerator() {
    var modal = document.getElementById("paymentModal");
    if (!modal) return null;
    var extras = document.querySelectorAll("#" + QR_BTN_ID);
    for (var i = 1; i < extras.length; i += 1) {
      if (extras[i] && extras[i].parentNode) extras[i].parentNode.removeChild(extras[i]);
    }
    var existing = document.getElementById(QR_BTN_ID);
    if (existing && !modal.contains(existing)) {
      if (existing.parentNode) existing.parentNode.removeChild(existing);
      existing = null;
    }
    var card = modal.querySelector(".modal-card") || modal;
    var btn = existing;
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = QR_BTN_ID;
    }
    bindQrBillButton(btn);
    var actions = card.querySelector(".modal-actions");
    if (actions && btn.parentNode !== card) {
      card.insertBefore(btn, actions);
    } else if (!btn.parentNode) {
      card.appendChild(btn);
    } else if (btn.parentNode !== card) {
      card.appendChild(btn);
    }
    localizeQrButton();
    if (document.getElementById(QR_MODAL_ID)) localizeQrBillModal();
    return btn;
  }

  function localizeQrButton() {
    var btn = document.getElementById(QR_BTN_ID);
    if (!btn) return;
    btn.textContent = t("qrBillBtn");
    btn.setAttribute("dir", currentDir());
  }

  function injectLiveTrustPulse() {
    var heading = document.querySelector(".hero .hero-title");
    if (!heading || !heading.parentNode) return null;
    var bar = document.getElementById(TRUST_ID);
    if (!bar) {
      bar = document.createElement("div");
      bar.id = TRUST_ID;
      bar.setAttribute("role", "status");
    }
    if (heading.nextElementSibling !== bar) {
      heading.parentNode.insertBefore(bar, heading.nextSibling);
    }
    localizeTrustPulse();
    return bar;
  }

  function localizeTrustPulse() {
    var bar = document.getElementById(TRUST_ID);
    if (!bar) return;
    bar.textContent = t("liveTrustPulse");
    bar.setAttribute("dir", currentDir());
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = [
      "#" + TRUST_ID + " {",
      "  display: block; max-width: 100%; margin: 0 auto 12px; padding: 8px 12px;",
      "  color: #9a3412; background: rgba(224,90,80,0.08); border: 1px solid rgba(224,90,80,0.22);",
      "  border-radius: 999px; font-size: 13px; font-weight: 700; line-height: 1.45;",
      "  text-align: center; overflow-wrap: anywhere; word-break: break-word;",
      "}",
      "#" + GRID_ID + " {",
      "  max-width: 960px; margin: 8px auto 28px; padding: 0 20px 8px; text-align: center;",
      "}",
      "#" + GRID_ID + " .rovgo-city-heading {",
      "  font-size: 18px; margin: 0 0 12px; color: #111111;",
      "}",
      "#" + GRID_ID + " .rovgo-city-list {",
      "  list-style: none; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 0; padding: 0;",
      "}",
      "#" + GRID_ID + " .rovgo-city-list a {",
      "  display: inline-block; padding: 6px 10px; border: 1px solid #e6ebf0; border-radius: 999px;",
      "  background: #fff; color: #1c1f23; text-decoration: none; font-size: 13px; font-weight: 600;",
      "}",
      "#" + GRID_ID + " .rovgo-city-list a:hover { border-color: #f0b8b3; color: #E05A50; }",
      "#" + GRID_ID + " .rovgo-city-extra { display: none; }",
      "#" + GRID_ID + ".is-expanded .rovgo-city-extra { display: list-item; }",
      "#" + GRID_ID + " .cities-toggle { margin-top: 10px; min-height: 40px; padding: 8px 14px; border-radius: 999px; border: 1.5px solid #E05A50; background: #fff; color: #111; font-weight: 700; cursor: pointer; }",
      "#" + QR_BTN_ID + " {",
      "  display: inline-flex; align-items: center; justify-content: center;",
      "  width: auto; min-height: 44px; height: 44px; margin: 12px 0 0; padding: 0 16px;",
      "  background: #fff; color: #1c1f23; border: 1px solid #9aa3ab; border-radius: 8px;",
      "  font-weight: 650; font-size: 14px; cursor: pointer;",
      "}",
      "#" + QR_BTN_ID + ":hover { background: #fff8f7; }",
      "#" + QR_MODAL_ID + " {",
      "  display: none; position: fixed; inset: 0; z-index: 520;",
      "  align-items: center; justify-content: center; padding: 16px;",
      "  box-sizing: border-box;",
      "}",
      "#" + QR_MODAL_ID + ".open { display: flex; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-backdrop {",
      "  position: absolute; inset: 0; background: rgba(15,18,22,0.58);",
      "}",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-card {",
      "  position: relative; z-index: 1; width: 100%; max-width: 420px;",
      "  max-height: calc(100vh - 32px); overflow: auto; background: #fff;",
      "  border: 1px solid #eadfdd; border-radius: 14px; padding: 22px 20px 18px;",
      "  box-shadow: 0 22px 50px rgba(0,0,0,0.2); color: #1c1f23;",
      "  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;",
      "}",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-close {",
      "  position: absolute; top: 14px; inset-inline-end: 10px; width: 36px; height: 36px; z-index: 2;",
      "  border: 0; background: transparent; color: #6b7280; font-size: 20px; cursor: pointer;",
      "}",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-swissbar {",
      "  height: 8px; margin: -22px -20px 18px; background: #D52B1E; border-radius: 14px 14px 0 0;",
      "}",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-cross {",
      "  display: inline-block; width: 18px; height: 18px; margin: 0 8px 0 0; vertical-align: -3px;",
      "  background: #D52B1E; position: relative;",
      "}",
      "[dir='rtl'] #" + QR_MODAL_ID + " .rovgo-qrbill-cross { margin: 0 0 0 8px; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-cross:before, #" + QR_MODAL_ID + " .rovgo-qrbill-cross:after {",
      "  content: ''; position: absolute; background: #fff;",
      "}",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-cross:before { left: 7px; top: 3px; width: 4px; height: 12px; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-cross:after { left: 3px; top: 7px; width: 12px; height: 4px; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-title {",
      "  margin: 0 36px 6px 0; font-size: 20px; color: #E05A50; line-height: 1.3;",
      "}",
      "[dir='rtl'] #" + QR_MODAL_ID + " .rovgo-qrbill-title { margin: 0 0 6px 36px; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-sub { margin: 0 0 10px; font-size: 13px; color: #4b5563; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-pending {",
      "  background: #fff7ed; border: 1px solid #fed7aa; color: #9a3412;",
      "  border-radius: 8px; padding: 10px 12px; font-size: 13px;",
      "}",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-qr {",
      "  display: block; width: 220px; height: 220px; max-width: 100%; margin: 12px auto;",
      "}",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-meta { margin-top: 8px; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-row { margin: 0 0 8px; font-size: 14px; overflow-wrap: anywhere; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-row strong { display: inline-block; min-width: 92px; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-actions { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-print, #" + QR_MODAL_ID + " .rovgo-qrbill-close-btn {",
      "  width: 100%; padding: 10px 12px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer;",
      "}",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-print { background: #E05A50; color: #fff; border: 1px solid #E05A50; }",
      "#" + QR_MODAL_ID + " .rovgo-qrbill-close-btn { background: #fff; color: #1c1f23; border: 1px solid #d1d5db; }",
      "[dir='rtl'] #" + TRUST_ID + ", [dir='rtl'] #" + GRID_ID + " { text-align: center; }",
      "@media (max-width: 390px) {",
      "  #" + TRUST_ID + " { border-radius: 12px; font-size: 12px; padding: 8px 10px; margin-left: 0; margin-right: 0; }",
      "  #" + GRID_ID + " { padding: 0 12px 8px; margin-bottom: 20px; }",
      "  #" + GRID_ID + " .rovgo-city-heading { font-size: 16px; }",
      "  #" + GRID_ID + " .rovgo-city-list a { font-size: 12px; padding: 6px 8px; }",
      "  #" + QR_MODAL_ID + " { padding: 10px; }",
      "  #" + QR_MODAL_ID + " .rovgo-qrbill-card { padding: 18px 14px 14px; max-width: 100%; }",
      "  #" + QR_MODAL_ID + " .rovgo-qrbill-qr { width: min(220px, 100%); height: auto; aspect-ratio: 1 / 1; }",
      "}",
      "@media print {",
      "  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }",
      "  body > *:not(#" + QR_MODAL_ID + ") { display: none !important; }",
      "  #" + QR_MODAL_ID + ", #" + QR_MODAL_ID + ".open {",
      "    display: block !important; position: static !important; inset: auto !important;",
      "    background: #fff !important; padding: 0 !important; overflow: visible !important;",
      "  }",
      "  #" + QR_MODAL_ID + " .rovgo-qrbill-backdrop, #" + QR_MODAL_ID + " .rovgo-no-print { display: none !important; }",
      "  #" + QR_MODAL_ID + " .rovgo-qrbill-card {",
      "    box-shadow: none !important; border: 0 !important; max-width: 100% !important;",
      "    max-height: none !important; overflow: visible !important; margin: 0 auto !important;",
      "  }",
      "}"
    ].join("\n");
    document.head.appendChild(style);
  }

  function refreshEnterpriseUi() {
    if (applyingUi) return;
    applyingUi = true;
    try {
      injectStyles();
      injectLiveTrustPulse();
      injectSwissQRBillGenerator();
      injectCityGrid();
      if (seoState.city) {
        if (seoState.sector) seoState.sectorTitle = sectorTitleFor(resolveSectorCode(seoState.sector) || seoState.sector) || seoState.sectorTitle;
        applyCitySeoCopy();
      }
    } finally {
      applyingUi = false;
    }
  }

  function observeLanguage() {
    if (!window.MutationObserver) return;
    var observer = new MutationObserver(function () {
      refreshEnterpriseUi();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "dir"] });
    if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ["lang", "dir"] });
  }

  function boot() {
    injectStyles();
    initProgrammaticCitySEO();
    injectLiveTrustPulse();
    injectSwissQRBillGenerator();
    observeLanguage();
    window.setTimeout(refreshEnterpriseUi, 50);
    window.setTimeout(refreshEnterpriseUi, 300);
    window.setTimeout(function () {
      if (seoState.city) prefillCityFields(seoState.city);
    }, 80);
  }

  window.ROVGO_V7 = {
    initProgrammaticCitySEO: initProgrammaticCitySEO,
    injectSwissQRBillGenerator: injectSwissQRBillGenerator,
    openSwissQRBillWindow: openSwissQRBillWindow,
    closeSwissQRBillModal: closeSwissQRBillModal,
    localizeQrBillModal: localizeQrBillModal,
    injectLiveTrustPulse: injectLiveTrustPulse,
    latestOrderId: latestOrderId,
    detectedGeoAmount: detectedGeoAmount,
    buildSpcPayload: buildSpcPayload,
    qrImageUrl: qrImageUrl
  };
  window.initProgrammaticCitySEO = initProgrammaticCitySEO;
  window.injectSwissQRBillGenerator = injectSwissQRBillGenerator;
  window.openSwissQRBillWindow = openSwissQRBillWindow;
  window.closeSwissQRBillModal = closeSwissQRBillModal;
  window.injectLiveTrustPulse = injectLiveTrustPulse;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
