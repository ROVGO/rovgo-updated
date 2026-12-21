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
  var ORDERS_KEY = "rovgo_orders";
  var COUNTER_KEY = "rovgo_order_counter";
  var FALLBACK_ORDER_ID = "10001";
  var DEFAULT_CREDITOR = "ROVGO, 3427 Utzenstorf, Bern";
  var IBAN_PENDING_NOTE = "IBAN wird nach Kontoaktivierung eingetragen / IBAN pending";
  var QR_API = "https://api.qrserver.com/v1/create-qr-code/?size=220x220&ecc=M&data=";

  var CITIES = [
    { name: "Utzenstorf (BE)", country: "CH" },
    { name: "Bern", country: "CH" },
    { name: "Zürich", country: "CH" },
    { name: "Basel", country: "CH" },
    { name: "Genève", country: "CH" },
    { name: "Lausanne", country: "CH" },
    { name: "Luzern", country: "CH" },
    { name: "St. Gallen", country: "CH" },
    { name: "Winterthur", country: "CH" },
    { name: "Biel/Bienne", country: "CH" },
    { name: "Solothurn", country: "CH" },
    { name: "Burgdorf", country: "CH" },
    { name: "Berlin", country: "DE" },
    { name: "München", country: "DE" },
    { name: "Wien", country: "AT" },
    { name: "Dubai", country: "AE" },
    { name: "Riyadh", country: "SA" },
    { name: "Cairo", country: "EG" }
  ];

  var SECTOR_CODES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "ROVGO"];

  var FALLBACK_I18N = {
    de: {
      cityGridHeading: "ROVGO. Standorte",
      qrBillBtn: "Swiss QR-Rechnung",
      liveTrustPulse: "Swiss Quality (3427 Utzenstorf) • 23 Branchen • 20 Sprachen • 0% Provision"
    },
    en: {
      cityGridHeading: "ROVGO. Locations",
      qrBillBtn: "Swiss QR-Bill",
      liveTrustPulse: "Swiss Quality (3427 Utzenstorf) • 23 sectors • 20 languages • 0% commission"
    },
    ar: {
      cityGridHeading: "مواقع ROVGO.",
      qrBillBtn: "فاتورة QR السويسرية",
      liveTrustPulse: "جودة سويسرية (3427 Utzenstorf) • 23 قطاعاً • 20 لغة • 0% عمولة"
    }
  };

  var applyingUi = false;
  var seoState = { city: "", sector: "", sectorTitle: "" };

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
    var parts = source.split("ROVGO.");
    if (parts.length === 1) {
      el.textContent = source;
      return;
    }
    for (var i = 0; i < parts.length; i += 1) {
      if (parts[i]) el.appendChild(document.createTextNode(parts[i]));
      if (i < parts.length - 1) {
        var brand = document.createElement("span");
        brand.className = "rovgo-inline";
        brand.setAttribute("dir", "ltr");
        brand.textContent = "ROVGO.";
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
      setMetaDescription("ROVGO. vermittelt " + sectorTitle + " in " + city + ". 0% Provision, 20 Sprachen, Swiss Quality aus 3427 Utzenstorf.");
    } else {
      document.title = "ROVGO. – Dienstleistungen in " + city;
      setMetaDescription("ROVGO. verbindet Kundinnen, Kunden und Anbieter in " + city + ". 0% Provision, 20 Sprachen, Swiss Quality aus 3427 Utzenstorf.");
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
        var link = document.createElement("a");
        link.href = cityHref(CITIES[i]);
        link.textContent = CITIES[i].name;
        item.appendChild(link);
        list.appendChild(item);
      }
      grid.appendChild(list);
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

  function detectedGeoAmount() {
    var priceEl = document.getElementById("paymentGeoPrice");
    var text = priceEl ? String(priceEl.textContent || "") : "";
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

  function openSwissQRBillWindow() {
    var cfg = readConfig();
    var ibanRaw = String(cfg.swissIban || "");
    var pending = isPendingIban(ibanRaw);
    var ibanDisplay = pending ? IBAN_PENDING_NOTE : formatIbanDisplay(ibanRaw);
    var creditor = creditorName();
    var amount = detectedGeoAmount();
    var refNum = latestOrderId();
    var payload = buildSpcPayload(ibanRaw, amount, refNum, creditor);
    var qrUrl = qrImageUrl(payload);
    var safeIban = escapeHtml(ibanDisplay);
    var safeCreditor = escapeHtml(creditor);
    var safeRef = escapeHtml(refNum);
    var safeAmount = escapeHtml(amount);
    var safeQr = escapeHtml(qrUrl);
    var pendingNote = pending
      ? '<p class="pending">' + escapeHtml(IBAN_PENDING_NOTE) + "</p>"
      : "";
    var html = "<!DOCTYPE html><html lang=\"de\"><head><meta charset=\"UTF-8\">"
      + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
      + "<title>ROVGO Swiss QR-Rechnung</title>"
      + "<style>"
      + "body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:24px;color:#1c1f23;background:#fff;}"
      + "h1{font-size:20px;margin:0 0 8px;color:#E05A50;}"
      + "p{margin:0 0 8px;font-size:14px;}"
      + ".bill{max-width:420px;margin:0 auto;border:1px solid #dfe3e8;border-radius:12px;padding:20px;}"
      + ".qr{display:block;width:220px;height:220px;margin:16px auto;}"
      + ".pending{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:8px;padding:10px 12px;font-size:13px;}"
      + ".meta{margin-top:12px;}"
      + ".meta strong{display:inline-block;min-width:92px;}"
      + "@media print{body{padding:0}.bill{border:0}}"
      + "</style></head><body><div class=\"bill\">"
      + "<h1>ROVGO. Swiss QR-Rechnung</h1>"
      + "<p>Partner Pro · 0% Provision · 3427 Utzenstorf, Bern</p>"
      + pendingNote
      + "<img class=\"qr\" src=\"" + safeQr + "\" width=\"220\" height=\"220\" alt=\"Swiss QR-Bill\">"
      + "<div class=\"meta\">"
      + "<p><strong>IBAN</strong> " + safeIban + "</p>"
      + "<p><strong>Zahlbar an</strong> " + safeCreditor + "</p>"
      + "<p><strong>Referenz</strong> " + safeRef + "</p>"
      + "<p><strong>Betrag</strong> " + safeAmount + " CHF</p>"
      + "</div>"
      + "<p><button type=\"button\" onclick=\"window.print()\">Drucken</button></p>"
      + "</div></body></html>";
    var popup = window.open("", "rovgoSwissQrBill", "width=460,height=760,noopener=no");
    if (!popup) return null;
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.__rovgoQrPayload = payload;
    popup.__rovgoQrUrl = qrUrl;
    return popup;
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
      btn.addEventListener("click", function (event) {
        event.preventDefault();
        openSwissQRBillWindow();
      });
    }
    var actions = card.querySelector(".modal-actions");
    if (actions && btn.parentNode !== card) {
      card.insertBefore(btn, actions);
    } else if (!btn.parentNode) {
      card.appendChild(btn);
    } else if (btn.parentNode !== card) {
      card.appendChild(btn);
    }
    localizeQrButton();
    return btn;
  }

  function localizeQrButton() {
    var btn = document.getElementById(QR_BTN_ID);
    if (!btn) return;
    btn.textContent = t("qrBillBtn");
    btn.setAttribute("dir", currentDir());
  }

  function injectLiveTrustPulse() {
    var heading = document.querySelector(".hero h1");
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
      "#" + QR_BTN_ID + " {",
      "  display: block; width: 100%; margin: 12px 0 0; padding: 10px 14px;",
      "  background: #fff; color: #E05A50; border: 1px solid #f0b8b3; border-radius: 8px;",
      "  font-weight: 700; font-size: 13px; cursor: pointer;",
      "}",
      "#" + QR_BTN_ID + ":hover { background: #fff8f7; }",
      "[dir='rtl'] #" + TRUST_ID + ", [dir='rtl'] #" + GRID_ID + " { text-align: center; }",
      "@media (max-width: 390px) {",
      "  #" + TRUST_ID + " { border-radius: 12px; font-size: 12px; padding: 8px 10px; margin-left: 0; margin-right: 0; }",
      "  #" + GRID_ID + " { padding: 0 12px 8px; margin-bottom: 20px; }",
      "  #" + GRID_ID + " .rovgo-city-heading { font-size: 16px; }",
      "  #" + GRID_ID + " .rovgo-city-list a { font-size: 12px; padding: 6px 8px; }",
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
    injectLiveTrustPulse: injectLiveTrustPulse,
    latestOrderId: latestOrderId,
    detectedGeoAmount: detectedGeoAmount,
    buildSpcPayload: buildSpcPayload,
    qrImageUrl: qrImageUrl
  };
  window.initProgrammaticCitySEO = initProgrammaticCitySEO;
  window.injectSwissQRBillGenerator = injectSwissQRBillGenerator;
  window.openSwissQRBillWindow = openSwissQRBillWindow;
  window.injectLiveTrustPulse = injectLiveTrustPulse;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
