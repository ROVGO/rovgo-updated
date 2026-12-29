/* ROVGO PWA: install entry, iOS sheet, standalone nav, update notice. Browser tab stays unchanged except the small ROVGO App entry. */
(function () {
  var deferredPrompt = null;

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
      if (window.matchMedia && window.matchMedia("(display-mode: minimal-ui)").matches) return true;
    } catch (err) {}
    return window.navigator.standalone === true;
  }

  function isIos() {
    var ua = window.navigator.userAgent || "";
    var iOS = /iPad|iPhone|iPod/.test(ua);
    var iPadOs = window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1;
    return iOS || iPadOs;
  }

  function tget(key, fallback) {
    var pack = window.ROVGO_I18N || {};
    var lang = (document.documentElement.lang || "de").slice(0, 2);
    var table = pack[lang] || pack.de || {};
    return table[key] || (pack.de && pack.de[key]) || fallback;
  }

  function applyStandaloneClass() {
    if (isStandalone()) {
      document.documentElement.classList.add("rovgo-standalone");
      if (document.body) document.body.classList.add("rovgo-standalone");
    }
  }

  function hideInstallEntries() {
    document.querySelectorAll(".rovgo-app-install").forEach(function (el) {
      el.hidden = true;
    });
  }

  function showInstallEntries() {
    if (isStandalone()) {
      hideInstallEntries();
      return;
    }
    document.querySelectorAll(".rovgo-app-install").forEach(function (el) {
      el.hidden = false;
    });
  }

  function closeSheet(id) {
    var sheet = document.getElementById(id);
    if (sheet) sheet.classList.remove("open");
  }

  function openSheet(id) {
    var sheet = document.getElementById(id);
    if (sheet) sheet.classList.add("open");
  }

  function scrollToId(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function activateNav(target) {
    document.querySelectorAll(".rovgo-app-nav [data-pwa-nav]").forEach(function (btn) {
      var on = btn.getAttribute("data-pwa-nav") === target;
      btn.classList.toggle("is-active", on);
      if (on) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
  }

  function goNav(target) {
    activateNav(target);
    if (target === "start") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (target === "sectors") {
      scrollToId("sectorsSection");
      return;
    }
    if (target === "ai") {
      scrollToId("aiChatSection");
      var chat = document.getElementById("chatInput");
      if (chat) chat.focus({ preventScroll: true });
      return;
    }
    if (target === "track") {
      scrollToId("trackSection");
      var track = document.getElementById("trackInput");
      if (track) track.focus({ preventScroll: true });
      return;
    }
    if (target === "signup") {
      var tab = document.getElementById("tabAnmeldung");
      if (tab) tab.click();
      scrollToId("partner");
    }
  }

  function onInstallClick(event) {
    event.preventDefault();
    if (isStandalone()) return;
    if (deferredPrompt && !isIos()) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.finally(function () {
        deferredPrompt = null;
      });
      return;
    }
    var lead = document.getElementById("rovgoIosLead");
    var steps = document.getElementById("rovgoIosSteps");
    var generic = document.getElementById("rovgoInstallLead");
    if (isIos()) {
      if (lead) lead.hidden = false;
      if (steps) steps.hidden = false;
      if (generic) generic.hidden = true;
    } else {
      if (lead) lead.hidden = true;
      if (steps) steps.hidden = true;
      if (generic) generic.hidden = false;
    }
    openSheet("rovgoIosSheet");
  }

  function showUpdateNotice() {
    if (!isStandalone()) return;
    var notice = document.getElementById("rovgoUpdateNotice");
    if (notice) notice.hidden = false;
  }

  function bind() {
    applyStandaloneClass();
    showInstallEntries();

    window.addEventListener("beforeinstallprompt", function (event) {
      event.preventDefault();
      deferredPrompt = event;
      showInstallEntries();
    });

    window.addEventListener("appinstalled", function () {
      deferredPrompt = null;
      hideInstallEntries();
    });

    document.querySelectorAll(".rovgo-app-install").forEach(function (btn) {
      btn.addEventListener("click", onInstallClick);
    });

    document.querySelectorAll(".rovgo-app-nav [data-pwa-nav]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        goNav(btn.getAttribute("data-pwa-nav"));
      });
    });

    var iosClose = document.getElementById("rovgoIosSheetClose");
    if (iosClose) iosClose.addEventListener("click", function () { closeSheet("rovgoIosSheet"); });
    var iosSheet = document.getElementById("rovgoIosSheet");
    if (iosSheet) {
      iosSheet.addEventListener("click", function (event) {
        if (event.target === iosSheet) closeSheet("rovgoIosSheet");
      });
    }

    var updateBtn = document.getElementById("rovgoUpdateBtn");
    if (updateBtn) {
      updateBtn.addEventListener("click", function () {
        window.__rovgoReloading = true;
        window.location.reload();
      });
    }

    window.addEventListener("rovgo-sw-updated", showUpdateNotice);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (isStandalone()) showUpdateNotice();
      });
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (!reg) return;
        if (reg.waiting && isStandalone()) showUpdateNotice();
        reg.addEventListener("updatefound", function () {
          var worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", function () {
            if (worker.state === "installed" && navigator.serviceWorker.controller && isStandalone()) {
              showUpdateNotice();
            }
          });
        });
      }).catch(function () {});
    }

    if (window.location.hash === "#partner" && /(?:\?|&)source=pwa(?:&|$)/.test(window.location.search)) {
      var signup = document.getElementById("tabAnmeldung");
      if (signup) signup.click();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind);
  } else {
    bind();
  }
})();
