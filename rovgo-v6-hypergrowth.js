/**
 * ROVGO v6.0 Hyper-Retention & Viral Referral Engine
 * Captures ?ref= attribution and injects the quiet Swiss partner referral card.
 * Existing v3.0 / v4.0 / v5.0 flows and production settings stay untouched.
 */
(function () {
  "use strict";

  var REF_KEY = "rovgo_referred_by";
  var ORDERS_KEY = "rovgo_orders";
  var COUNTER_KEY = "rovgo_order_counter";
  var FALLBACK_ORDER_ID = "10001";
  var REF_BASE = "https://rovgo.ch/?ref=";
  var COPY_RESET_MS = 2500;

  var FALLBACK_I18N = {
    de: {
      referralEyebrow: "ROVGO. NETWORK & GOLD PARTNER PROGRAM",
      referralHeading: "Gemeinsam wachsen – 0% Provision im Abo oder 5% pro Auftrag ohne Abo für alle",
      referralBody: "Laden Sie Freunde oder Geschäftspartner ein: Ab 3 aktiven Partner-Abos erhalten Sie 3 Bonusmonate und das Gold Founding Partner Badge.",
      referralPartnerCta: "Partner werden",
      referralCopy: "Link kopieren",
      referralCopied: "✓ Kopiert"
    },
    en: {
      referralEyebrow: "ROVGO. NETWORK & GOLD PARTNER PROGRAM",
      referralHeading: "Grow together – 0% commission for subscribers, or 5% per job without a subscription for everyone",
      referralBody: "Invite friends or business partners: from 3 active partner subscriptions you receive 3 bonus months and the Gold Founding Partner Badge.",
      referralPartnerCta: "Become a partner",
      referralCopy: "Copy link",
      referralCopied: "✓ Copied"
    },
    ar: {
      referralEyebrow: "برنامج شركاء ROVGO. والولاء الذهبي",
      referralHeading: "ننمو معاً – 0% عمولة للجميع",
      referralBody: "ادعُ أصدقاءك أو شركاءك: عند تفعيل 3 اشتراكات شركاء تحصل على 3 أشهر إضافية وشارة الشريك المؤسس الذهبي.",
      referralPartnerCta: "كن شريكاً",
      referralCopy: "نسخ الرابط",
      referralCopied: "✓ تم النسخ"
    }
  };

  var copyTimer = 0;
  var copiedActive = false;
  var applyingUi = false;
  var watchingOrders = false;
  var INDEXNOW_PING_KEY = "rovgo_indexnow_last_ping";
  var INDEXNOW_INTERVAL_MS = 86400000;
  var INDEXNOW_FALLBACK_KEY = "cacfd2a5091778bde712875d6f581230";

  function currentLang() {
    return (document.documentElement.lang || document.body.lang || "de").slice(0, 2).toLowerCase();
  }

  function packFor(lang) {
    var site = window.ROVGO_I18N || {};
    return site[lang] || site.de || FALLBACK_I18N[lang] || FALLBACK_I18N.de;
  }

  function t(key) {
    var lang = currentLang();
    var pack = packFor(lang);
    var fallback = FALLBACK_I18N[lang] || FALLBACK_I18N.en || FALLBACK_I18N.de;
    return pack[key] || (window.ROVGO_I18N && window.ROVGO_I18N.de && window.ROVGO_I18N.de[key]) || fallback[key] || FALLBACK_I18N.de[key] || key;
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

  function sanitizeRef(raw) {
    return String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  }

  function requestForm() {
    return document.getElementById("mainForm")
      || document.getElementById("requestForm");
  }

  function referredByValue(ref) {
    var clean = sanitizeRef(ref);
    return clean ? ("VIP_REF_" + clean) : "";
  }

  function ensureReferredByInput(value) {
    var form = requestForm();
    if (!form) return null;
    var input = form.querySelector('input[name="referred_by"]');
    if (!input) {
      input = document.createElement("input");
      input.type = "hidden";
      input.name = "referred_by";
      input.id = "rovgoReferredBy";
      form.appendChild(input);
    }
    if (value) input.value = value;
    return input;
  }

  function captureReferralCode() {
    var raw = "";
    try {
      raw = String(new URLSearchParams(window.location.search).get("ref") || "");
    } catch (err) {
      raw = "";
    }
    var clean = sanitizeRef(raw);
    if (clean) storageSet(REF_KEY, clean);
    var stored = sanitizeRef(storageGet(REF_KEY) || "");
    var attributed = referredByValue(stored);
    if (attributed) ensureReferredByInput(attributed);
    return stored;
  }

  function readOrders() {
    try {
      return JSON.parse(storageGet(ORDERS_KEY) || "{}") || {};
    } catch (err) {
      return {};
    }
  }

  function latestOrderId() {
    var orders = readOrders();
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

  var identifiedPartner = null;

  function referralUrl() {
    if (identifiedPartner && identifiedPartner.referral_code) {
      return "https://rovgo.ch/partner-werden?ref=" + encodeURIComponent(identifiedPartner.referral_code);
    }
    if (identifiedPartner && identifiedPartner.slug) {
      return "https://rovgo.ch/?partner=" + encodeURIComponent(identifiedPartner.slug);
    }
    return REF_BASE + latestOrderId();
  }

  function identifyPartner() {
    if (typeof fetch !== "function") return Promise.resolve(null);
    return fetch("/api/v1/partner/me", { credentials: "include", headers: { Accept: "application/json" } })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        identifiedPartner = data && data.ok && data.partner ? data.partner : null;
        return identifiedPartner;
      })
      .catch(function () {
        identifiedPartner = null;
        return null;
      });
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
      if (parts[i]) el.appendChild(document.createTextNode(i === 0 ? parts[i] : parts[i].replace(/^\.+/, "")));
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

  function injectStyles() {
    if (document.getElementById("rovgo-v6-style")) return;
    var style = document.createElement("style");
    style.id = "rovgo-v6-style";
    style.textContent = [
      "#rovgo-referral-hub {",
      "  max-width: 860px;",
      "  margin: 24px auto;",
      "  padding: 20px 24px;",
      "  background: #FFFFFF;",
      "  border: 2px solid #E05A50;",
      "  border-radius: 16px;",
      "  box-sizing: border-box;",
      "  width: calc(100% - 24px);",
      "}",
      "#rovgo-referral-hub .rovgo-ref-eyebrow {",
      "  margin: 0 0 8px;",
      "  font-size: 11.5px;",
      "  font-weight: 800;",
      "  letter-spacing: 0.08em;",
      "  text-transform: uppercase;",
      "  color: #E05A50;",
      "}",
      "#rovgo-referral-hub .rovgo-ref-heading {",
      "  margin: 0 0 8px;",
      "  font-size: 22px;",
      "  line-height: 1.3;",
      "  color: #1c1f23;",
      "  font-weight: 800;",
      "}",
      "#rovgo-referral-hub .rovgo-ref-body {",
      "  margin: 0 0 16px;",
      "  font-size: 14.5px;",
      "  line-height: 1.55;",
      "  color: #4b5563;",
      "}",
      "#rovgo-ref-become { display: flex; width: fit-content; margin: 16px auto 0; }",
      "#rovgo-referral-hub .rovgo-ref-row {",
      "  display: flex;",
      "  gap: 10px;",
      "  align-items: stretch;",
      "  flex-wrap: wrap;",
      "}",
      "#rovgo-ref-link {",
      "  flex: 1 1 auto;",
      "  min-width: 0;",
      "  min-height: 44px;",
      "  height: auto;",
      "  direction: ltr;",
      "  unicode-bidi: isolate;",
      "  text-align: left;",
      "  background: #ffffff !important;",
      "  border: 1px solid #cbd5e1 !important;",
      "  border-radius: 8px !important;",
      "  padding: 11px 14px !important;",
      "  color: #1e293b !important;",
      "  font-size: 14px;",
      "  width: auto;",
      "}",
      "#rovgo-copy-ref {",
      "  flex: 0 0 auto;",
      "  background: #E05A50;",
      "  color: #FFFFFF;",
      "  border: none;",
      "  border-radius: 8px;",
      "  padding: 11px 18px;",
      "  font-size: 14px;",
      "  font-weight: 700;",
      "  cursor: pointer;",
      "  white-space: nowrap;",
      "}",
      "#rovgo-copy-ref:hover { background: #c94b42; }",
      "#rovgo-referral-hub .rovgo-inline {",
      "  direction: ltr;",
      "  unicode-bidi: isolate;",
      "  font-weight: 800;",
      "  color: #E05A50;",
      "}",
      "[dir='rtl'] #rovgo-referral-hub { text-align: start; }",
      "[dir='rtl'] #rovgo-referral-hub .rovgo-ref-eyebrow { letter-spacing: 0; text-transform: none; }",
      "@media (max-width: 640px) {",
      "  #rovgo-referral-hub { margin: 16px 12px; padding: 16px; width: auto; }",
      "  #rovgo-referral-hub .rovgo-ref-heading { font-size: 18px; }",
      "  #rovgo-referral-hub .rovgo-ref-row { flex-direction: column; }",
      "  #rovgo-ref-link { flex: 0 0 auto; width: 100% !important; height: auto; min-height: 44px; }",
      "  #rovgo-copy-ref { width: 100%; }",
      "}",
      "@media print {",
      "  #rovgo-referral-hub { display: none !important; }",
      "}"
    ].join("\n");
    document.head.appendChild(style);
  }

  function copyWithFallback(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).catch(function () {
        return execCopy(text);
      });
    }
    return Promise.resolve(execCopy(text));
  }

  function execCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.setAttribute("dir", "ltr");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
    } catch (err) {}
    document.body.removeChild(area);
  }

  function setCopyButtonLabel(copied) {
    var btn = document.getElementById("rovgo-copy-ref");
    if (!btn) return;
    btn.textContent = copied ? t("referralCopied") : t("referralCopy");
  }

  function onCopyClick(event) {
    if (event) event.preventDefault();
    var input = document.getElementById("rovgo-ref-link");
    var value = input ? String(input.value || referralUrl()) : referralUrl();
    copyWithFallback(value).then(function () {
      copiedActive = true;
      setCopyButtonLabel(true);
      if (copyTimer) window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(function () {
        copiedActive = false;
        setCopyButtonLabel(false);
        copyTimer = 0;
      }, COPY_RESET_MS);
    });
  }

  function syncReferralLink() {
    var input = document.getElementById("rovgo-ref-link");
    if (!input) return;
    input.value = referralUrl();
    input.setAttribute("dir", "ltr");
  }

  function localizeCard() {
    var hub = document.getElementById("rovgo-referral-hub");
    if (!hub) return;
    var eyebrow = hub.querySelector(".rovgo-ref-eyebrow");
    var heading = hub.querySelector(".rovgo-ref-heading");
    var body = hub.querySelector(".rovgo-ref-body");
    if (eyebrow) appendBrandSafeText(eyebrow, t("referralEyebrow"));
    if (heading) heading.textContent = t("referralHeading");
    if (body) body.textContent = t("referralBody");
    setCopyButtonLabel(copiedActive);
    var dir = document.documentElement.dir || document.body.dir || "ltr";
    hub.setAttribute("dir", dir);
    var link = document.getElementById("rovgo-ref-link");
    if (link) link.setAttribute("dir", "ltr");
  }

  function injectPartnerReferralCard() {
    injectStyles();
    var footer = document.querySelector("footer");
    if (!footer || !footer.parentNode) return null;
    var hub = document.getElementById("rovgo-referral-hub");
    if (!hub) {
      hub = document.createElement("section");
      hub.id = "rovgo-referral-hub";
      hub.setAttribute("aria-labelledby", "rovgo-ref-heading");

      var eyebrow = document.createElement("p");
      eyebrow.className = "rovgo-ref-eyebrow";

      var heading = document.createElement("h2");
      heading.className = "rovgo-ref-heading";
      heading.id = "rovgo-ref-heading";

      var body = document.createElement("p");
      body.className = "rovgo-ref-body";

      var row = document.createElement("div");
      row.className = "rovgo-ref-row";
      row.id = "rovgo-ref-partner-row";

      var input = document.createElement("input");
      input.type = "text";
      input.id = "rovgo-ref-link";
      input.setAttribute("readonly", "readonly");
      input.setAttribute("dir", "ltr");
      input.setAttribute("spellcheck", "false");
      input.setAttribute("autocomplete", "off");

      var button = document.createElement("button");
      button.type = "button";
      button.id = "rovgo-copy-ref";
      button.addEventListener("click", onCopyClick);

      var partnerBtn = document.createElement("button");
      partnerBtn.type = "button";
      partnerBtn.id = "rovgo-ref-become";
      partnerBtn.className = "btn-primary";
      partnerBtn.addEventListener("click", function () {
        var cta = document.querySelector(".js-partner-cta");
        if (cta) cta.click();
        else window.location.href = "/partner-werden";
      });

      row.appendChild(input);
      row.appendChild(button);
      hub.appendChild(eyebrow);
      hub.appendChild(heading);
      var accent = document.createElement("span");
      accent.className = "heading-accent";
      accent.setAttribute("aria-hidden", "true");
      hub.appendChild(accent);
      hub.appendChild(body);
      hub.appendChild(row);
      hub.appendChild(partnerBtn);
      footer.parentNode.insertBefore(hub, footer);
    } else if (hub.nextElementSibling !== footer) {
      footer.parentNode.insertBefore(hub, footer);
    }
    syncReferralLink();
    localizeCard();
    syncReferralVisibility();
    return hub;
  }

  function syncReferralVisibility() {
    var row = document.getElementById("rovgo-ref-partner-row");
    var become = document.getElementById("rovgo-ref-become");
    var identified = !!identifiedPartner;
    if (row) row.hidden = !identified;
    if (become) {
      become.hidden = identified;
      become.textContent = t("referralPartnerCta") || t("partner") || "Partner werden";
    }
  }

  function refreshReferralUi() {
    if (applyingUi) return;
    applyingUi = true;
    try {
      captureReferralCode();
      injectPartnerReferralCard();
    } finally {
      applyingUi = false;
    }
  }

  function observeLanguage() {
    if (!window.MutationObserver) return;
    var observer = new MutationObserver(function () {
      refreshReferralUi();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "dir"] });
    if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ["lang", "dir"] });
  }

  function watchOrderUpdates() {
    if (watchingOrders) return;
    watchingOrders = true;
    var confirmEl = document.getElementById("mainConfirm");
    if (confirmEl && window.MutationObserver) {
      var observer = new MutationObserver(function () {
        syncReferralLink();
        captureReferralCode();
      });
      observer.observe(confirmEl, { attributes: true, childList: true, subtree: true, attributeFilter: ["style", "class"] });
    }
    var form = requestForm();
    if (form) {
      form.addEventListener("reset", function () {
        window.setTimeout(function () {
          captureReferralCode();
          syncReferralLink();
        }, 0);
      });
      form.addEventListener("submit", function () {
        window.setTimeout(syncReferralLink, 50);
        window.setTimeout(syncReferralLink, 400);
        window.setTimeout(syncReferralLink, 1200);
      });
    }
    window.addEventListener("storage", function (event) {
      if (!event || event.key === ORDERS_KEY || event.key === COUNTER_KEY || event.key === REF_KEY) {
        refreshReferralUi();
      }
    });
  }

  function readIndexNowKey() {
    try {
      if (typeof ROVGO_CONFIG !== "undefined" && ROVGO_CONFIG && ROVGO_CONFIG.indexNowKey) {
        return String(ROVGO_CONFIG.indexNowKey).trim();
      }
    } catch (err) {}
    return INDEXNOW_FALLBACK_KEY;
  }

  function pingIndexNow() {
    try {
      if (!window.location || window.location.hostname !== "rovgo.ch") return;
      var now = Date.now();
      var last = 0;
      try {
        last = parseInt(window.localStorage.getItem(INDEXNOW_PING_KEY) || "0", 10) || 0;
      } catch (err) {
        last = 0;
      }
      if (last && (now - last) < INDEXNOW_INTERVAL_MS) return;
      var key = readIndexNowKey();
      if (!/^[0-9a-f]{32}$/.test(key)) return;
      try {
        window.localStorage.setItem(INDEXNOW_PING_KEY, String(now));
      } catch (err) {}
      // Browser POST JSON is blocked by CORS, and text/plain POST is rejected
      // with HTTP 415 (Chrome logs that as a console error). IndexNow documents
      // GET ?url=&key=&keyLocation= for submissions; no-cors keeps it silent.
      var keyLocation = "https://rovgo.ch/" + key + ".txt";
      [
        "https://rovgo.ch/",
        "https://rovgo.ch/llms.txt",
        "https://rovgo.ch/llms-full.txt",
        "https://rovgo.ch/sitemap.xml"
      ].forEach(function (pageUrl) {
        fetch(
          "https://api.indexnow.org/indexnow?url=" + encodeURIComponent(pageUrl)
            + "&key=" + encodeURIComponent(key)
            + "&keyLocation=" + encodeURIComponent(keyLocation),
          { method: "GET", mode: "no-cors", keepalive: true }
        ).catch(function () {});
      });
    } catch (err) {}
  }

  function scheduleIndexNowPing() {
    try {
      var run = function () {
        try { pingIndexNow(); } catch (err) {}
      };
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(run, { timeout: 4000 });
      } else {
        window.setTimeout(run, 4000);
      }
    } catch (err) {
      try {
        window.setTimeout(function () {
          try { pingIndexNow(); } catch (inner) {}
        }, 4000);
      } catch (timerErr) {}
    }
  }

  function boot() {
    captureReferralCode();
    injectPartnerReferralCard();
    observeLanguage();
    watchOrderUpdates();
    identifyPartner().then(function () {
      refreshReferralUi();
    });
    window.setTimeout(refreshReferralUi, 50);
    window.setTimeout(refreshReferralUi, 300);
    scheduleIndexNowPing();
  }

  window.ROVGO_V6 = {
    captureReferralCode: captureReferralCode,
    injectPartnerReferralCard: injectPartnerReferralCard,
    latestOrderId: latestOrderId,
    referralUrl: referralUrl,
    sanitizeRef: sanitizeRef,
    pingIndexNow: pingIndexNow
  };
  window.captureReferralCode = captureReferralCode;
  window.injectPartnerReferralCard = injectPartnerReferralCard;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
