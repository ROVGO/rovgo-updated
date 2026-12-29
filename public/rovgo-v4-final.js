/**
 * ROVGO v4.0 Final Polish & Accessibility Layer
 * Scoped so existing v3.0 layouts, header chrome, chips, and modals stay intact.
 */
(function () {
  "use strict";

  var SPEECH_LOCALES = {
    de: "de-CH",
    en: "en-US",
    fr: "fr-CH",
    it: "it-CH",
    es: "es-ES",
    ar: "ar-SA",
    pt: "pt-PT",
    tr: "tr-TR",
    nl: "nl-NL",
    pl: "pl-PL",
    ru: "ru-RU",
    uk: "uk-UA",
    zh: "zh-CN",
    ja: "ja-JP",
    ko: "ko-KR",
    hi: "hi-IN",
    sv: "sv-SE",
    el: "el-GR",
    sq: "sq-AL",
    id: "id-ID"
  };

  var I18N = {
    de: {
      savingsTitle: "0% Provision im Abo oder 5% pro Auftrag ohne Abo – Ihr voller Betrag",
      savingsLead: "ROVGO. berechnet 0% Provision im Abo oder 5% pro Auftrag ohne Abo. Der Auftragswert bleibt vollständig bei Ihnen.",
      savingsLabel: "Auftragswert (CHF)",
      savingsCommission: "ROVGO. Provision",
      savingsKeep: "Dein voller Betrag",
      printReceipt: "Beleg drucken / als PDF speichern",
      micStart: "Spracheingabe starten",
      micStop: "Spracheingabe stoppen",
      micUnsupported: "Spracheingabe wird in diesem Browser nicht unterstützt",
      micDenied: "Mikrofonzugriff wurde verweigert. Bitte erlauben Sie das Mikrofon in den Browser-Einstellungen.",
      micListening: "Aufnahme läuft…",
      micError: "Spracheingabe ist gerade nicht möglich.",
      aiAssist: "ROVGO Ai",
      aiAssistUndo: "Rückgängig",
      aiAssistApplySector: "Sektor übernehmen",
      aiAssistBusy: "Beschreibung wird strukturiert…",
      aiAssistError: "Die Beschreibung konnte gerade nicht strukturiert werden.",
      aiAssistEmpty: "Bitte zuerst eine Beschreibung eingeben oder einsprechen.",
      aiAssistDone: "Beschreibung strukturiert."
    },
    en: {
      savingsTitle: "0% commission for subscribers, or 5% per job without a subscription — you keep the full amount",
      savingsLead: "ROVGO. charges 0% commission for subscribers, or 5% per job without a subscription. You keep 100% of the order value.",
      savingsLabel: "Order value (CHF)",
      savingsCommission: "ROVGO. Commission",
      savingsKeep: "You keep 100%",
      printReceipt: "Print receipt / Save PDF",
      micStart: "Start voice input",
      micStop: "Stop voice input",
      micUnsupported: "Voice input is not supported in this browser"
    },
    fr: {
      savingsTitle: "0 % de commission — vous gardez le montant intégral",
      savingsLead: "ROVGO. applique 0 % de commission. Vous conservez 100 % de la valeur de la commande.",
      savingsLabel: "Valeur de la commande (CHF)",
      savingsCommission: "Commission ROVGO.",
      savingsKeep: "Vous gardez 100 %",
      printReceipt: "Imprimer le reçu / Enregistrer en PDF",
      micStart: "Démarrer la saisie vocale",
      micStop: "Arrêter la saisie vocale",
      micUnsupported: "La saisie vocale n'est pas prise en charge par ce navigateur"
    },
    it: {
      savingsTitle: "0 % di commissione — tieni l'intero importo",
      savingsLead: "ROVGO. applica lo 0 % di commissione. Tieni il 100 % del valore dell'incarico.",
      savingsLabel: "Valore dell'incarico (CHF)",
      savingsCommission: "Commissione ROVGO.",
      savingsKeep: "Tieni il 100 %",
      printReceipt: "Stampa ricevuta / Salva PDF",
      micStart: "Avvia input vocale",
      micStop: "Interrompi input vocale",
      micUnsupported: "L'input vocale non è supportato in questo browser"
    },
    ar: {
      savingsTitle: "عمولة 0٪ — مستحقاتك بالكامل",
      savingsLead: "تتقاضى ROVGO. عمولة 0٪. تحتفظ بكامل قيمة الطلب.",
      savingsLabel: "قيمة الطلب (CHF)",
      savingsCommission: "عمولة ROVGO.",
      savingsKeep: "صافي مستحقاتك بالكامل",
      printReceipt: "طباعة الإيصال / حفظ PDF",
      micStart: "بدء الإدخال الصوتي",
      micStop: "إيقاف الإدخال الصوتي",
      micUnsupported: "الإدخال الصوتي غير مدعوم في هذا المتصفح"
    },
    es: {
      savingsTitle: "0 % de comisión — conservas el importe completo",
      savingsLead: "ROVGO. aplica un 0 % de comisión. Conservas el 100 % del valor del pedido.",
      savingsLabel: "Valor del pedido (CHF)",
      savingsCommission: "Comisión ROVGO.",
      savingsKeep: "Conservas el 100 %",
      printReceipt: "Imprimir recibo / Guardar PDF",
      micStart: "Iniciar entrada de voz",
      micStop: "Detener entrada de voz",
      micUnsupported: "La entrada de voz no es compatible con este navegador"
    }
  };

  var AR_LABELS = [
    { match: ["Anfrage senden", "إرسال الطلب"], value: "إرسال طلب" },
    { match: ["Für Privatpersonen & Unternehmen weltweit"], value: "للأفراد والشركات حول العالم" },
    { match: ["Strasse / الشارع", "Strasse/الشارع"], value: "الشارع" },
    { match: ["Nr. / رقم", "Nr./رقم"], value: "رقم المبنى" },
    { match: ["Privatperson / فرد", "Privatperson/فرد"], value: "فرد" }
  ];

  var MIC_SVG =
    '<svg class="rovgo-mic-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="9" y="3" width="6" height="11" rx="3"></rect>' +
      '<path d="M5 11a7 7 0 0 0 14 0"></path>' +
      '<path d="M12 18v3"></path>' +
      '<path d="M8 21h8"></path>' +
    "</svg>";

  var speechSessions = [];
  var applyingPolish = false;

  function currentLang() {
    return (document.documentElement.lang || "de").slice(0, 2).toLowerCase();
  }

  function isArabic() {
    return currentLang() === "ar" || document.documentElement.dir === "rtl" || document.body.dir === "rtl";
  }

  function t(key) {
    var live = window.ROVGO_I18N && (window.ROVGO_I18N[currentLang()] || window.ROVGO_I18N.de);
    if (live && live[key]) return live[key];
    var pack = I18N[currentLang()] || I18N.en;
    return pack[key] || I18N.en[key] || I18N.de[key] || key;
  }

  function formatChf(amount) {
    var n = Math.round(Number(amount) || 0);
    var sign = n < 0 ? "-" : "";
    var digits = String(Math.abs(n));
    return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  }

  function injectStyles() {
    if (document.getElementById("rovgo-v4-style")) return;
    var style = document.createElement("style");
    style.id = "rovgo-v4-style";
    style.textContent = [
      "#requestForm input:not([type='checkbox']):not([type='radio']):not([type='hidden']),",
      "#requestForm select,",
      "#requestForm textarea,",
      "#requestForm button[type='submit'],",
      "#mainForm input:not([type='checkbox']):not([type='radio']):not([type='hidden']),",
      "#mainForm select,",
      "#mainForm textarea,",
      "#mainForm button[type='submit'],",
      "#mainForm .combo-toggle,",
      "#herzensForm input:not([type='checkbox']):not([type='radio']):not([type='hidden']),",
      "#herzensForm textarea,",
      "#herzensForm button[type='submit'],",
      "#herzensForm .combo-toggle,",
      "#reviewForm textarea,",
      "#reviewForm button[type='submit'],",
      "#trackInput,",
      "#trackBtn,",
      "#chatInput,",
      "#chatSend,",
      "#rovgo-val-input,",
      ".main-search > button,",
      ".ai-banner > button {",
      "  min-height: 44px !important;",
      "  height: 44px !important;",
      "  font-size: 14px !important;",
      "  border-radius: 8px !important;",
      "}",
      "#chatSend, #trackBtn { padding-inline: 18px !important; }",
      ".rovgo-mic-wrap { position: relative; display: block; width: 100%; min-width: 0; }",
      "#aiChatSection .rovgo-mic-wrap { flex: 1 1 auto; }",
      "#descInput.rovgo-has-mic, #chatInput.rovgo-has-mic, textarea.rovgo-has-mic, input.rovgo-has-mic {",
      "  padding-inline-end: 54px !important;",
      "}",
      "#descInput.rovgo-has-assist { padding-inline-end: 14px !important; }",
      ".rovgo-mic-trigger {",
      "  position: absolute;",
      "  inset-inline-end: 8px;",
      "  top: 50%;",
      "  transform: translateY(-50%);",
      "  width: 38px;",
      "  height: 38px;",
      "  min-height: 38px !important;",
      "  min-width: 38px;",
      "  padding: 0 !important;",
      "  border-radius: 50% !important;",
      "  border: 1.5px solid #E05A50;",
      "  background: #FFFFFF;",
      "  color: #E05A50;",
      "  display: inline-flex;",
      "  align-items: center;",
      "  justify-content: center;",
      "  cursor: pointer;",
      "  z-index: 2;",
      "  box-shadow: none;",
      "  font-size: 0 !important;",
      "  line-height: 0;",
      "}",
      ".rovgo-mic-wrap.is-textarea .rovgo-mic-trigger { top: 10px; transform: none; }",
      ".rovgo-desc-tools {",
      "  display: flex;",
      "  justify-content: flex-end;",
      "  align-items: center;",
      "  gap: 8px;",
      "  margin-top: 8px;",
      "}",
      ".rovgo-desc-tools .rovgo-mic-trigger {",
      "  position: static;",
      "  transform: none;",
      "  inset: auto;",
      "}",
      ".rovgo-ai-trigger {",
      "  position: static;",
      "  min-height: 38px !important;",
      "  height: 38px;",
      "  padding: 0 12px !important;",
      "  border-radius: 999px !important;",
      "  border: 1.5px solid #E05A50;",
      "  background: #FFFFFF;",
      "  color: #111111;",
      "  font-size: 12px !important;",
      "  font-weight: 800;",
      "  line-height: 1;",
      "  cursor: pointer;",
      "  white-space: nowrap;",
      "}",
      ".rovgo-ai-trigger:hover { background: #fff5f4; }",
      ".rovgo-ai-trigger:focus-visible { outline: 2px solid rgba(224,90,80,0.45); outline-offset: 2px; }",
      ".rovgo-mic-status { min-height: 18px; margin-top: 6px; font-size: 13px; font-weight: 600; color: #9a3412; }",
      ".rovgo-mic-trigger:hover, .rovgo-mic-trigger.is-listening { background: #fff5f4; }",
      ".rovgo-mic-trigger.is-listening { box-shadow: 0 0 0 3px rgba(224,90,80,0.18); }",
      ".rovgo-mic-trigger:focus-visible { outline: 2px solid rgba(224,90,80,0.45); outline-offset: 2px; }",
      "[dir='rtl'] .rovgo-mic-trigger { inset-inline-end: 8px; }",
      "#rovgo-savings-card {",
      "  max-width: 800px;",
      "  margin: 28px auto;",
      "  background: #FFFFFF;",
      "  border: 1px solid #E05A50;",
      "  border-radius: 16px;",
      "  padding: 24px 22px;",
      "  box-sizing: border-box;",
      "}",
      "#rovgo-savings-card .rovgo-savings-brand { margin-bottom: 10px; }",
      "#rovgo-savings-card h2 { color: #E05A50; font-size: 22px; margin: 0 0 8px; }",
      "#rovgo-savings-card p { color: #4b5563; font-size: 14.5px; margin: 0 0 16px; }",
      "#rovgo-savings-card label { display: block; font-weight: 700; margin-bottom: 6px; font-size: 14px; }",
      "#rovgo-savings-card .rovgo-savings-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 16px; }",
      "#rovgo-savings-card .rovgo-savings-tile {",
      "  background: #fff;",
      "  border: 1px solid #e6ebf0;",
      "  border-radius: 12px;",
      "  padding: 14px 14px 12px;",
      "}",
      "#rovgo-savings-card .rovgo-savings-tile strong { display: block; font-size: 13px; color: #646c73; margin-bottom: 6px; }",
      "#rovgo-savings-card .rovgo-savings-tile span { display: block; font-size: 20px; font-weight: 800; direction: ltr; unicode-bidi: isolate; }",
      "#rovgo-savings-card .rovgo-savings-commission { border-color: #E05A50; background: #fffafa; }",
      "#rovgo-savings-card .rovgo-savings-commission span { color: #E05A50; }",
      "#rovgo-savings-card .rovgo-savings-keep { border-color: #E05A50; background: #fffafa; }",
      "#rovgo-savings-card .rovgo-savings-keep span { color: #E05A50; }",
      "#rovgo-savings-card .rovgo-inline, #rovgo-savings-card .rovgo-brand { direction: ltr; unicode-bidi: isolate; }",
      "#rovgo-print-receipt {",
      "  display: block;",
      "  width: 100%;",
      "  margin-top: 14px;",
      "  min-height: 44px;",
      "  height: 44px;",
      "  font-size: 14px;",
      "  border-radius: 8px;",
      "  border: 1px solid #E05A50;",
      "  background: #FFFFFF;",
      "  color: #E05A50;",
      "  font-weight: 700;",
      "  cursor: pointer;",
      "}",
      "#rovgo-print-receipt:hover { background: #fff8f7; }",
      "@media (max-width: 640px) {",
      "  #rovgo-savings-card { margin: 20px 12px; padding: 20px 16px; }",
      "  #rovgo-savings-card .rovgo-savings-grid { grid-template-columns: 1fr; }",
      "}",
      "@media print {",
      "  header, footer, .mobile-sticky, .hero, .ai-banner, .section-wrap, .grid-4,",
      "  #aiChatSection, #partner, #herzensForm, #reviewForm, .modal-overlay,",
      "  #rovgo-savings-card, #rovgo-print-receipt, .adsbygoogle, iframe {",
      "    display: none !important;",
      "  }",
      "  body { background: #fff !important; padding: 0 !important; }",
      "  #trackSection {",
      "    display: block !important;",
      "    max-width: 100% !important;",
      "    margin: 0 !important;",
      "    border: 1px solid #E05A50 !important;",
      "    box-shadow: none !important;",
      "  }",
      "  #trackInput, #trackBtn { display: none !important; }",
      "}"
    ].join("\n");
    document.head.appendChild(style);
  }

  function findFaqAnchor() {
    return document.getElementById("faqSection")
      || (document.querySelector("[data-i18n='faqTitle']") && document.querySelector("[data-i18n='faqTitle']").closest(".section-wrap, .form-box, section"));
  }

  function ensureSavingsCard() {
    var card = document.getElementById("rovgo-savings-card");
    var faq = findFaqAnchor();
    if (!faq || !faq.parentNode) return card;
    if (!card) {
      card = document.createElement("section");
      card.id = "rovgo-savings-card";
      card.setAttribute("aria-labelledby", "rovgo-savings-title");
      card.innerHTML =
        '<div class="rovgo-savings-brand"><span class="rovgo-brand">ROVGO<span class="rovgo-square" aria-hidden="true"></span></span></div>' +
        '<h2 id="rovgo-savings-title"></h2>' +
        '<p id="rovgo-savings-lead"></p>' +
        '<label for="rovgo-val-input" id="rovgo-savings-label"></label>' +
        '<input type="number" id="rovgo-val-input" min="0" step="50" value="4000" inputmode="decimal">' +
        '<div class="rovgo-savings-grid">' +
          '<div class="rovgo-savings-tile rovgo-savings-commission"><strong id="rovgo-savings-commission-label"></strong><span id="rovgo-savings-commission-value"></span></div>' +
          '<div class="rovgo-savings-tile rovgo-savings-keep"><strong id="rovgo-savings-keep-label"></strong><span id="rovgo-savings-keep-value"></span></div>' +
        "</div>";
      faq.parentNode.insertBefore(card, faq);
      var input = card.querySelector("#rovgo-val-input");
      input.addEventListener("input", updateSavingsValues);
      input.addEventListener("change", updateSavingsValues);
    } else if (card.nextElementSibling !== faq) {
      faq.parentNode.insertBefore(card, faq);
    }
    localizeSavingsCard();
    updateSavingsValues();
    return card;
  }

  function setLabelWithBrand(el, text) {
    if (!el) return;
    el.innerHTML = "";
    var value = String(text || "");
    var parts = value.split(/ROVGO\.+/);
    if (parts.length === 1) {
      el.textContent = value;
      return;
    }
    if (parts[0]) el.appendChild(document.createTextNode(parts[0]));
    var brand = document.createElement("span");
    brand.className = "rovgo-brand rovgo-brand-text";
    brand.setAttribute("dir", "ltr");
    brand.appendChild(document.createTextNode("ROVGO"));
    var square = document.createElement("span");
    square.className = "rovgo-square";
    square.setAttribute("aria-hidden", "true");
    brand.appendChild(square);
    el.appendChild(brand);
    if (parts[1]) el.appendChild(document.createTextNode(parts[1].replace(/^\.+/, "")));
  }

  function localizeSavingsCard() {
    var title = document.getElementById("rovgo-savings-title");
    if (!title) return;
    setLabelWithBrand(title, t("savingsTitle"));
    setLabelWithBrand(document.getElementById("rovgo-savings-lead"), t("savingsLead"));
    document.getElementById("rovgo-savings-label").textContent = t("savingsLabel");
    setLabelWithBrand(document.getElementById("rovgo-savings-commission-label"), t("savingsCommission"));
    document.getElementById("rovgo-savings-keep-label").textContent = t("savingsKeep");
  }

  function updateSavingsValues() {
    var input = document.getElementById("rovgo-val-input");
    if (!input) return;
    var amount = parseFloat(String(input.value).replace(/'/g, "").replace(",", "."));
    if (!isFinite(amount) || amount < 0) amount = 0;
    var commission = document.getElementById("rovgo-savings-commission-value");
    var keep = document.getElementById("rovgo-savings-keep-value");
    if (commission) {
      commission.setAttribute("dir", "ltr");
      commission.textContent = "0 CHF (0 %)";
    }
    if (keep) {
      keep.setAttribute("dir", "ltr");
      keep.textContent = formatChf(amount) + " CHF (100 %)";
    }
  }

  function ensurePrintButton() {
    var section = document.getElementById("trackSection");
    if (!section) return;
    var btn = document.getElementById("rovgo-print-receipt");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "rovgo-print-receipt";
      btn.addEventListener("click", function () {
        try { window.print(); } catch (err) {}
      });
      btn.hidden = true;
      section.appendChild(btn);
    }
    btn.textContent = t("printReceipt");
    var actions = document.getElementById("trackActions");
    btn.hidden = !(actions && actions.classList.contains("is-visible"));
  }

  function fieldStatusEl(field) {
    var wrap = field && field.parentNode;
    if (!wrap) return null;
    var status = wrap.querySelector(".rovgo-mic-status");
    if (!status) {
      status = document.createElement("div");
      status.className = "rovgo-mic-status";
      status.setAttribute("aria-live", "polite");
      wrap.appendChild(status);
    }
    return status;
  }

  function setFieldStatus(field, message) {
    var status = fieldStatusEl(field);
    if (status) status.textContent = message || "";
    var assist = document.getElementById("descAssistStatus");
    if (assist && field && field.id === "descInput") assist.textContent = message || "";
  }

  function wrapWithMic(field) {
    if (!field || field.dataset.rovgoMic === "1") return;
    var parent = field.parentNode;
    if (!parent) return;
    var wrap = document.createElement("div");
    wrap.className = "rovgo-mic-wrap" + (field.tagName === "TEXTAREA" ? " is-textarea" : "");
    parent.insertBefore(wrap, field);
    wrap.appendChild(field);
    field.classList.add("rovgo-has-mic");
    field.dataset.rovgoMic = "1";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "rovgo-mic-trigger";
    btn.innerHTML = MIC_SVG;
    wrap.appendChild(btn);
    bindSpeech(field, btn);
  }

  function speechSupported() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  function bindSpeech(field, btn) {
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    var rec = null;
    var listening = false;

    function setListening(on) {
      listening = !!on;
      btn.classList.toggle("is-listening", listening);
      btn.setAttribute("aria-pressed", listening ? "true" : "false");
      btn.setAttribute("aria-label", listening ? t("micStop") : t("micStart"));
      btn.title = btn.getAttribute("aria-label");
    }

    setListening(false);

    if (!Rec) {
      btn.setAttribute("aria-label", t("micUnsupported"));
      btn.title = t("micUnsupported");
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        setFieldStatus(field, t("micUnsupported"));
      });
      speechSessions.push({
        refresh: function () {
          setListening(false);
          btn.setAttribute("aria-label", t("micUnsupported"));
          btn.title = t("micUnsupported");
        }
      });
      return;
    }

    rec = new Rec();
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    rec.onresult = function (event) {
      try {
        var transcript = event.results && event.results[0] && event.results[0][0] && event.results[0][0].transcript;
        if (!transcript) return;
        var next = String(transcript).trim();
        if (!next) return;
        field.value = field.value ? (field.value.replace(/\s+$/, "") + " " + next) : next;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      } catch (err) {}
    };
    rec.onend = function () {
      setListening(false);
      setFieldStatus(field, "");
    };
    rec.onerror = function (event) {
      setListening(false);
      var err = event && event.error ? String(event.error) : "";
      if (err === "not-allowed" || err === "service-not-allowed") {
        setFieldStatus(field, t("micDenied"));
      } else if (err === "language-not-supported") {
        setFieldStatus(field, t("micError"));
      } else if (err && err !== "aborted" && err !== "no-speech") {
        setFieldStatus(field, t("micError"));
      } else {
        setFieldStatus(field, "");
      }
    };

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      rec.lang = SPEECH_LOCALES[currentLang()] || "de-CH";
      try {
        if (listening) {
          rec.stop();
          setListening(false);
          setFieldStatus(field, "");
        } else {
          rec.start();
          setListening(true);
          setFieldStatus(field, t("micListening"));
        }
      } catch (err) {
        try { rec.stop(); } catch (stopErr) {}
        setListening(false);
        setFieldStatus(field, t("micError"));
      }
    });

    speechSessions.push({
      refresh: function () {
        rec.lang = SPEECH_LOCALES[currentLang()] || "de-CH";
        setListening(listening);
      },
      stop: function () {
        try { rec.stop(); } catch (err) {}
        setListening(false);
      }
    });
  }

  var lastAssistOriginal = "";
  var lastSuggestedSector = "";

  function localizeAiButton(btn) {
    if (!btn) return;
    btn.textContent = t("aiAssist");
    btn.setAttribute("aria-label", t("aiAssist"));
    btn.title = t("aiAssist");
  }

  function bindAiAssist(field, btn) {
    localizeAiButton(btn);
    var undoBtn = document.getElementById("descAssistUndo");
    var sectorBtn = document.getElementById("descAssistSector");
    var actions = document.getElementById("descAssistActions");

    function showActions(showUndo, showSector) {
      if (!actions) return;
      actions.hidden = !(showUndo || showSector);
      if (undoBtn) undoBtn.hidden = !showUndo;
      if (sectorBtn) sectorBtn.hidden = !showSector;
    }

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      var text = String(field.value || "").trim();
      if (!text) {
        setFieldStatus(field, t("aiAssistEmpty"));
        return;
      }
      lastAssistOriginal = field.value;
      setFieldStatus(field, t("aiAssistBusy"));
      btn.disabled = true;
      var countryEl = document.getElementById("countrySelect");
      var plzEl = document.getElementById("plzInput");
      var sectorEl = document.getElementById("sectorSelect");
      var controller = typeof AbortController === "function" ? new AbortController() : null;
      var timer = setTimeout(function () { if (controller) controller.abort(); }, 15000);
      fetch("/api/v1/ai-describe", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify({
          text: text,
          lang: currentLang(),
          country: countryEl ? countryEl.value : "",
          plz: plzEl ? plzEl.value : "",
          currentSector: sectorEl ? sectorEl.value : ""
        })
      }).then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, data: data };
        });
      }).then(function (result) {
        clearTimeout(timer);
        btn.disabled = false;
        if (!result.ok || !result.data || !result.data.text) {
          setFieldStatus(field, t("aiAssistError"));
          return;
        }
        field.value = result.data.text;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        lastSuggestedSector = result.data.suggestedSector || "";
        var professionEl = document.getElementById("professionInput");
        if (professionEl && !String(professionEl.value || "").trim() && result.data.suggestedProfession) {
          professionEl.value = result.data.suggestedProfession;
          professionEl.dispatchEvent(new Event("input", { bubbles: true }));
        }
        var canApply = lastSuggestedSector && sectorEl && !sectorEl.value;
        showActions(true, canApply);
        setFieldStatus(field, t("aiAssistDone"));
      }).catch(function () {
        clearTimeout(timer);
        btn.disabled = false;
        setFieldStatus(field, t("aiAssistError"));
      });
    });

    if (undoBtn && undoBtn.dataset.bound !== "1") {
      undoBtn.dataset.bound = "1";
      undoBtn.addEventListener("click", function () {
        if (!lastAssistOriginal) return;
        field.value = lastAssistOriginal;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        showActions(false, false);
        setFieldStatus(field, "");
      });
    }
    if (sectorBtn && sectorBtn.dataset.bound !== "1") {
      sectorBtn.dataset.bound = "1";
      sectorBtn.addEventListener("click", function () {
        var sectorEl = document.getElementById("sectorSelect");
        if (!sectorEl || !lastSuggestedSector) return;
        sectorEl.value = lastSuggestedSector;
        sectorEl.dispatchEvent(new Event("change", { bubbles: true }));
        if (typeof window.setSelectedSector === "function") {
          try { window.setSelectedSector(lastSuggestedSector); } catch (err) {}
        }
        sectorBtn.hidden = true;
      });
    }

    speechSessions.push({
      refresh: function () { localizeAiButton(btn); }
    });
  }

  function ensureVoiceInputs() {
    wrapWithMic(document.getElementById("descInput"));
    wrapWithMic(document.getElementById("chatInput"));
    var extras = document.querySelectorAll("#aiChatSection input[type='text'], #aiChatSection textarea");
    extras.forEach(function (el) {
      if (el.id !== "chatInput") wrapWithMic(el);
    });
  }

  function replaceExactText(root, from, to) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.indexOf(from) !== -1) {
        node.nodeValue = node.nodeValue.split(from).join(to);
      }
    }
  }

  function polishCopy() {
    replaceExactText(document.body, "ProvisionErster", "Provision • Erster");
    if (!isArabic()) return;
    AR_LABELS.forEach(function (item) {
      item.match.forEach(function (from) {
        document.querySelectorAll("h1,h2,h3,p,label,button,option,span,strong,a,div").forEach(function (el) {
          if (el.children.length === 0 && el.textContent && el.textContent.trim() === from) {
            el.textContent = item.value;
          }
        });
        replaceExactText(document.body, from, item.value);
      });
    });
    var sendBtn = document.querySelector("#mainForm button[type='submit'], #requestForm button[type='submit']");
    if (sendBtn && /Anfrage senden|إرسال الطلب/.test(sendBtn.textContent || "")) {
      sendBtn.textContent = "إرسال طلب";
    }
    var street = document.querySelector("[data-i18n='street']");
    if (street) street.textContent = "الشارع";
    var number = document.querySelector("[data-i18n='number']");
    if (number) number.textContent = "رقم المبنى";
    var priv = document.querySelector("option[data-i18n='private'], option[value='private']");
    if (priv) priv.textContent = "فرد";
  }

  function refreshLocalizedUi() {
    if (applyingPolish) return;
    applyingPolish = true;
    try {
      polishCopy();
      localizeSavingsCard();
      updateSavingsValues();
      ensurePrintButton();
      speechSessions.forEach(function (session) {
        if (session.refresh) session.refresh();
      });
    } finally {
      applyingPolish = false;
    }
  }

  function observeLanguage() {
    var observer = new MutationObserver(function () {
      refreshLocalizedUi();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "dir"] });
    if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ["lang", "dir"] });
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    try {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (window.__rovgoReloading) return;
        var standalone = false;
        try { standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true; } catch (err) {}
        if (standalone) {
          window.dispatchEvent(new Event("rovgo-sw-updated"));
          return;
        }
        window.__rovgoReloading = true;
        window.location.reload();
      });
    } catch (err) {}
  }

  function boot() {
    injectStyles();
    var faqWrap = document.querySelector("[data-i18n='faqTitle']");
    if (faqWrap) {
      var section = faqWrap.closest(".section-wrap") || faqWrap.closest(".form-box");
      if (section && !section.id) section.id = "faqSection";
    }
    ensurePrintButton();
    ensureVoiceInputs();
    refreshLocalizedUi();
    observeLanguage();
    registerServiceWorker();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
