/**
 * ROVGO v5.0 Future Agentic & Viral Growth Engine
 * Offline drafts, lead scoring, WebMCP prefill, and localized sharing.
 * Existing v3.0 / v4.0 flows and production settings stay untouched.
 */
(function () {
  "use strict";

  var DRAFT_KEY = "rovgo_smart_draft";
  var PRIORITY_SUFFIX = "Swiss-Verified-0%-Commission";
  var SHARE_URL = "https://rovgo.ch/";

  var URGENCY_KEYWORDS = [
    "sofort", "dringend", "heute", "eilig",
    "urgent", "asap", "today", "immediately",
    "immédiatement",
    "urgente", "subito",
    "عاجل", "فوري", "اليوم", "ضروري", "مستعجل",
    "acil", "pilne", "срочно", "терміново", "紧急", "緊急", "긴급",
    "तत्काल", "brådskande", "επείγον", "urgjent", "mendesak"
  ];

  var I18N = {
    de: {
      shareLabel: "ROVGO. teilen",
      shareText: "Entdecke ROVGO. – Schweizer KI-Marktplatz mit 0% Provision im Abo oder 5% pro Auftrag ohne Abo."
    },
    en: {
      shareLabel: "Share ROVGO.",
      shareText: "Discover ROVGO. — Swiss AI marketplace with 0% commission for subscribers, or 5% per job without a subscription."
    },
    fr: {
      shareLabel: "Partager ROVGO.",
      shareText: "Découvrez ROVGO. — marketplace IA suisse avec 0 % de commission."
    },
    it: {
      shareLabel: "Condividi ROVGO.",
      shareText: "Scopri ROVGO. — marketplace IA svizzero con 0% di commissione."
    },
    ar: {
      shareLabel: "شارك ROVGO.",
      shareText: "اكتشف ROVGO. — سوق سويسري مدعوم بالذكاء الاصطناعي بعمولة 0٪."
    }
  };

  var applyingShareUi = false;
  var draftBound = false;
  var scoreBound = false;
  var webmcpRegistered = false;

  function currentLang() {
    return (document.documentElement.lang || document.body.lang || "de").slice(0, 2).toLowerCase();
  }

  function t(key) {
    var pack = I18N[currentLang()] || I18N.en;
    return pack[key] || I18N.en[key] || I18N.de[key] || key;
  }

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (err) {}
  }

  function storageRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (err) {}
  }

  function queryParam(name) {
    try {
      return String(new URLSearchParams(window.location.search).get(name) || "").trim();
    } catch (err) {
      return "";
    }
  }

  function descField() {
    return document.getElementById("descInput")
      || document.querySelector("#mainForm textarea[name='description']");
  }

  function requestForm() {
    return document.getElementById("mainForm")
      || document.getElementById("requestForm");
  }

  function accountSelect() {
    return document.getElementById("accountTypeSelect")
      || document.querySelector("#mainForm select[name='accountType']");
  }

  function cityInput() {
    var form = requestForm();
    return (form && form.querySelector("input[name='city']"))
      || document.querySelector("#mainForm input[name='city']");
  }

  function countryField() {
    return document.getElementById("countrySelect")
      || document.querySelector("#mainForm [name='country']");
  }

  function sectorField() {
    return document.getElementById("sectorSelect")
      || document.querySelector("#mainForm select[name='sector']");
  }

  function ensurePriorityInput() {
    var form = requestForm();
    if (!form) return null;
    var input = form.querySelector('input[name="rovgo_lead_priority"]');
    if (!input) {
      input = document.createElement("input");
      input.type = "hidden";
      input.name = "rovgo_lead_priority";
      input.id = "rovgoLeadPriority";
      form.appendChild(input);
    }
    return input;
  }

  function normalizeText(value) {
    return String(value || "").toLowerCase();
  }

  function hasUrgency(text) {
    var hay = normalizeText(text);
    if (!hay) return false;
    for (var i = 0; i < URGENCY_KEYWORDS.length; i += 1) {
      if (hay.indexOf(URGENCY_KEYWORDS[i].toLowerCase()) !== -1) return true;
    }
    return false;
  }

  function scoreLead(accountType, description) {
    var company = String(accountType || "").toLowerCase() === "company";
    var desc = String(description || "");
    var urgent = hasUrgency(desc);
    if (company && urgent) return "VIP_URGENT_B2B";
    if (company || desc.trim().length > 120) return "HIGH_VALUE_PROJECT";
    if (urgent) return "URGENT_REQUEST";
    return "STANDARD";
  }

  function priorityValue(score) {
    return String(score || "STANDARD") + " | " + PRIORITY_SUFFIX;
  }

  function updateLeadPriority() {
    var input = ensurePriorityInput();
    var account = accountSelect();
    var desc = descField();
    var score = scoreLead(account ? account.value : "", desc ? desc.value : "");
    if (input) input.value = priorityValue(score);
    return score;
  }

  function restoreDraft() {
    var desc = descField();
    if (!desc) return false;
    if (queryParam("q")) return false;
    if (String(desc.value || "").trim()) return false;
    var draft = storageGet(DRAFT_KEY);
    if (!draft) return false;
    desc.value = draft;
    return true;
  }

  function saveDraft() {
    var desc = descField();
    if (!desc) return;
    var value = String(desc.value || "");
    if (value.trim()) storageSet(DRAFT_KEY, value);
    else storageRemove(DRAFT_KEY);
  }

  function clearDraft() {
    storageRemove(DRAFT_KEY);
  }

  function requestSubmittedSuccessfully() {
    var confirmEl = document.getElementById("mainConfirm");
    if (!confirmEl) return false;
    var visible = confirmEl.style.display === "block" || window.getComputedStyle(confirmEl).display !== "none";
    return visible && String(confirmEl.textContent || "").trim().length > 0;
  }

  function bindDraft() {
    var desc = descField();
    var form = requestForm();
    if (!desc || draftBound) return;
    draftBound = true;
    if (restoreDraft()) updateLeadPriority();
    desc.addEventListener("input", saveDraft);
    desc.addEventListener("change", saveDraft);
    if (form) {
      form.addEventListener("reset", function () {
        window.setTimeout(function () {
          if (requestSubmittedSuccessfully()) clearDraft();
        }, 0);
      });
    }
    var confirmEl = document.getElementById("mainConfirm");
    if (confirmEl && window.MutationObserver) {
      var observer = new MutationObserver(function () {
        if (requestSubmittedSuccessfully()) clearDraft();
      });
      observer.observe(confirmEl, { attributes: true, childList: true, subtree: true, attributeFilter: ["style", "class"] });
    }
  }

  function bindLeadScorer() {
    var form = requestForm();
    if (!form || scoreBound) return;
    scoreBound = true;
    ensurePriorityInput();
    updateLeadPriority();
    form.addEventListener("input", updateLeadPriority);
    form.addEventListener("change", updateLeadPriority);
    form.addEventListener("submit", function () {
      updateLeadPriority();
    }, true);
    form.addEventListener("reset", function () {
      window.setTimeout(updateLeadPriority, 0);
    });
  }

  function resolveSector(raw) {
    var cleaned = String(raw || "").trim();
    if (!cleaned) return "";
    if (typeof window.resolveSectorParam === "function") {
      try {
        var resolved = window.resolveSectorParam(cleaned);
        if (resolved) return resolved;
      } catch (err) {}
    }
    if (/^[a-v]$/i.test(cleaned)) return cleaned.toUpperCase();
    if (/^rovgo$/i.test(cleaned)) return "ROVGO";
    var select = sectorField();
    if (!select) return "";
    var needle = cleaned.toLowerCase();
    for (var i = 0; i < select.options.length; i += 1) {
      var opt = select.options[i];
      if (String(opt.value).toLowerCase() === needle) return opt.value;
      if (String(opt.textContent || "").trim().toLowerCase() === needle) return opt.value;
    }
    return "";
  }

  function applySector(raw) {
    var code = resolveSector(raw);
    if (!code) return;
    if (typeof window.setSelectedSector === "function") {
      try {
        window.setSelectedSector(code);
        return;
      } catch (err) {}
    }
    var select = sectorField();
    if (select) select.value = code;
  }

  function resolveCountry(raw) {
    var cleaned = String(raw || "").trim();
    if (!cleaned) return "";
    if (typeof window.resolveCountryParam === "function") {
      try {
        var resolved = window.resolveCountryParam(cleaned);
        if (resolved) return resolved;
      } catch (err) {}
    }
    var iso = cleaned.toUpperCase();
    if (iso === "UK") iso = "GB";
    if (/^[A-Z]{2}$/.test(iso)) return iso;
    var list = window.ROVGO_COUNTRIES || [];
    var needle = cleaned.toLowerCase();
    for (var i = 0; i < list.length; i += 1) {
      var country = list[i] || {};
      if (String(country.iso || "").toLowerCase() === needle) return country.iso;
      if (String(country.de || "").toLowerCase() === needle) return country.iso;
      if (String(country.en || "").toLowerCase() === needle) return country.iso;
    }
    return "";
  }

  function applyCountry(raw) {
    var iso = resolveCountry(raw);
    if (!iso) return;
    if (typeof window.applyCountrySelection === "function") {
      try {
        window.applyCountrySelection(iso);
        return;
      } catch (err) {}
    }
    var combo = document.getElementById("countryCombo");
    if (combo && typeof window.setComboValue === "function") {
      try {
        window.setComboValue(combo, iso, true);
        return;
      } catch (err) {}
    }
    var field = countryField();
    if (field) {
      field.value = iso;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function scrollToForm() {
    if (typeof window.jumpToRequestForm === "function") {
      try {
        window.jumpToRequestForm();
        return;
      } catch (err) {}
    }
    var form = requestForm();
    if (form) form.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function prefillServiceRequest(params) {
    var data = params || {};
    if (data.sector) applySector(data.sector);
    var desc = descField();
    if (desc && data.description != null) {
      desc.value = String(data.description).slice(0, 2000);
      desc.dispatchEvent(new Event("input", { bubbles: true }));
    }
    var city = cityInput();
    if (city && data.city != null) {
      city.value = String(data.city);
      city.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (data.country) applyCountry(data.country);
    updateLeadPriority();
    scrollToForm();
    return { status: "ready_for_user_confirmation", commission: "0%" };
  }

  function registerWebMcp() {
    if (webmcpRegistered) return;
    try {
      var ctx = navigator.modelContext;
      if (!ctx || typeof ctx.registerTool !== "function") return;
      ctx.registerTool({
        name: "rovgo_prefill_service_request",
        description: "Prefill the ROVGO service request form with sector, description, city, and country. The user confirms before sending. Commission is 0%.",
        inputSchema: {
          type: "object",
          properties: {
            sector: { type: "string", description: "Sector code or name, e.g. K or IT" },
            description: { type: "string", description: "Request description" },
            city: { type: "string", description: "City" },
            country: { type: "string", description: "Country ISO code or name, e.g. CH" }
          }
        },
        execute: function (input) {
          return Promise.resolve(prefillServiceRequest(input || {}));
        }
      });
      webmcpRegistered = true;
    } catch (err) {}
  }

  function sharePayload() {
    return {
      title: "ROVGO.",
      text: t("shareText"),
      url: SHARE_URL
    };
  }

  function whatsappUrl(shareData) {
    var data = shareData || sharePayload();
    return "https://wa.me/?text=" + encodeURIComponent(String(data.text || "") + " " + String(data.url || SHARE_URL));
  }

  function openWhatsApp(shareData) {
    var href = whatsappUrl(shareData);
    try {
      window.open(href, "_blank", "noopener,noreferrer");
    } catch (err) {
      window.location.href = href;
    }
    return href;
  }

  function onShareClick(event) {
    if (event) event.preventDefault();
    var shareData = sharePayload();
    if (navigator.share) {
      try {
        var result = navigator.share(shareData);
        if (result && typeof result.catch === "function") {
          result.catch(function (err) {
            if (err && (err.name === "AbortError" || err.name === "NotAllowedError")) return;
            openWhatsApp(shareData);
          });
        }
        return;
      } catch (err) {}
    }
    openWhatsApp(shareData);
  }

  function injectStyles() {
    if (document.getElementById("rovgo-v5-style")) return;
    var style = document.createElement("style");
    style.id = "rovgo-v5-style";
    style.textContent = [
      "#rovgo-track-actions {",
      "  display: flex;",
      "  flex-wrap: wrap;",
      "  gap: 10px;",
      "  margin-top: 14px;",
      "  align-items: stretch;",
      "}",
      "#rovgo-track-actions #rovgo-print-receipt,",
      "#rovgo-viral-share {",
      "  flex: 1 1 180px;",
      "  width: auto !important;",
      "  margin-top: 0 !important;",
      "  min-height: 44px;",
      "  height: 44px;",
      "  font-size: 14px;",
      "  border-radius: 8px;",
      "  font-weight: 700;",
      "  cursor: pointer;",
      "  box-sizing: border-box;",
      "}",
      "#rovgo-viral-share {",
      "  display: inline-flex;",
      "  align-items: center;",
      "  justify-content: center;",
      "  gap: 8px;",
      "  padding: 10px 14px;",
      "  border: 1px solid #128C7E;",
      "  background: #FFFFFF;",
      "  color: #128C7E;",
      "  text-align: center;",
      "}",
      "#rovgo-viral-share:hover { background: #f3fbf9; }",
      "#rovgo-viral-share .rovgo-inline, #rovgo-viral-share .rovgo-brand {",
      "  direction: ltr;",
      "  unicode-bidi: isolate;",
      "}",
      "@media (max-width: 640px) {",
      "  #rovgo-track-actions { flex-direction: column; }",
      "  #rovgo-track-actions #rovgo-print-receipt, #rovgo-viral-share { flex-basis: auto; width: 100% !important; }",
      "}",
      "@media print {",
      "  #rovgo-track-actions, #rovgo-viral-share { display: none !important; }",
      "}"
    ].join("\n");
    document.head.appendChild(style);
  }

  function localizeShareButton() {
    var btn = document.getElementById("rovgo-viral-share");
    if (!btn) return;
    var label = t("shareLabel");
    btn.setAttribute("aria-label", label);
    btn.title = label;
    if (btn.getAttribute("data-rovgo-share-label") === label && btn.querySelector(".rovgo-inline")) return;
    btn.setAttribute("data-rovgo-share-label", label);
    btn.innerHTML = "";
    var parts = label.split(/ROVGO\.+/);
    if (parts.length === 1) {
      btn.textContent = label;
      return;
    }
    if (parts[0]) btn.appendChild(document.createTextNode(parts[0]));
    var brand = document.createElement("span");
    brand.className = "rovgo-brand rovgo-brand-text";
    brand.setAttribute("dir", "ltr");
    brand.appendChild(document.createTextNode("ROVGO"));
    var square = document.createElement("span");
    square.className = "rovgo-square";
    square.setAttribute("aria-hidden", "true");
    brand.appendChild(square);
    btn.appendChild(brand);
    if (parts[1]) btn.appendChild(document.createTextNode(parts[1].replace(/^\.+/, "")));
  }

  function ensureShareButton() {
    var section = document.getElementById("trackSection");
    if (!section) return;
    var printBtn = document.getElementById("rovgo-print-receipt");
    var row = document.getElementById("rovgo-track-actions");
    if (!row) {
      row = document.createElement("div");
      row.id = "rovgo-track-actions";
      if (printBtn && printBtn.parentNode) {
        printBtn.parentNode.insertBefore(row, printBtn);
      } else {
        section.appendChild(row);
      }
    }
    if (printBtn && printBtn.parentNode !== row) row.appendChild(printBtn);
    var shareBtn = document.getElementById("rovgo-viral-share");
    if (!shareBtn) {
      shareBtn = document.createElement("button");
      shareBtn.type = "button";
      shareBtn.id = "rovgo-viral-share";
      shareBtn.addEventListener("click", onShareClick);
      row.appendChild(shareBtn);
    } else if (shareBtn.parentNode !== row) {
      row.appendChild(shareBtn);
    }
    localizeShareButton();
  }

  function refreshShareUi() {
    if (applyingShareUi) return;
    applyingShareUi = true;
    try {
      ensureShareButton();
    } finally {
      applyingShareUi = false;
    }
  }

  function observeLanguage() {
    if (!window.MutationObserver) return;
    var observer = new MutationObserver(function () {
      refreshShareUi();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "dir"] });
    if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ["lang", "dir"] });
  }

  function watchPrintButton() {
    var section = document.getElementById("trackSection");
    if (!section || !window.MutationObserver) return;
    var observer = new MutationObserver(function () {
      var printBtn = document.getElementById("rovgo-print-receipt");
      var row = document.getElementById("rovgo-track-actions");
      var shareBtn = document.getElementById("rovgo-viral-share");
      if (!printBtn || !row || !shareBtn || printBtn.parentNode !== row || shareBtn.parentNode !== row) {
        refreshShareUi();
      }
    });
    observer.observe(section, { childList: true, subtree: true });
  }

  function boot() {
    injectStyles();
    bindDraft();
    bindLeadScorer();
    registerWebMcp();
    refreshShareUi();
    observeLanguage();
    watchPrintButton();
    window.setTimeout(refreshShareUi, 50);
    window.setTimeout(refreshShareUi, 300);
  }

  window.ROVGO_V5 = {
    scoreLead: scoreLead,
    priorityValue: priorityValue,
    updateLeadPriority: updateLeadPriority,
    restoreDraft: restoreDraft,
    clearDraft: clearDraft,
    prefillServiceRequest: prefillServiceRequest,
    whatsappUrl: whatsappUrl,
    sharePayload: sharePayload
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
