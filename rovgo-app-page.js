/* ROVGO App download page: install prompt, iOS steps, Play slot, 20-language i18n. */
(function () {
  var LANGS = ["de", "en", "fr", "it", "es", "ar", "pt", "tr", "nl", "pl", "ru", "uk", "zh", "ja", "ko", "hi", "sv", "el", "sq", "id"];
  var deferredPrompt = null;
  var currentLang = "de";

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
    } catch (err) {}
    return window.navigator.standalone === true;
  }

  function isIos() {
    var ua = window.navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  }

  function pack() {
    return window.ROVGO_I18N || {};
  }

  function applyLang(lang) {
    if (LANGS.indexOf(lang) === -1) lang = "de";
    currentLang = lang;
    var t = pack()[lang] || pack().de || {};
    document.documentElement.lang = lang === "de" ? "de-CH" : lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.body.dir = document.documentElement.dir;
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      if (el.classList.contains("rovgo-mark") || el.querySelector(".rovgo-mark")) return;
      var key = el.getAttribute("data-i18n");
      if (t[key]) el.textContent = t[key];
    });
    document.querySelectorAll("#appLangBar button[data-lang], #appLangPopup button[data-lang]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-lang") === lang);
    });
    var popup = document.getElementById("appLangPopup");
    if (popup) popup.style.display = "none";
    if (t.pwaApp) document.title = t.pwaApp + " – ROVGO";
    styleSubBrands(document.body);
  }

  function styleSubBrands(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest("script, style, title, textarea, .rovgo-brand, .rovgo-inline, .rovgo-mark")) return NodeFilter.FILTER_REJECT;
        if (!node.nodeValue || node.nodeValue.indexOf("ROVGO") === -1) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var source = node.nodeValue;
      var pattern = /ROVGO(?![A-Za-z])(?:\.|[ \u00a0]+([A-Za-z][A-Za-z0-9+]*))?/g;
      var last = 0;
      var match;
      var frag = document.createDocumentFragment();
      var changed = false;
      while ((match = pattern.exec(source))) {
        changed = true;
        if (match.index > last) frag.appendChild(document.createTextNode(source.slice(last, match.index)));
        if (match[1]) {
          var mark = document.createElement("span");
          mark.className = "rovgo-mark";
          mark.setAttribute("dir", "ltr");
          mark.setAttribute("data-suffix", match[1]);
          var name = document.createElement("span");
          name.className = "rovgo-mark-name";
          name.textContent = "ROVGO";
          var suffix = document.createElement("span");
          suffix.className = "rovgo-mark-suffix";
          suffix.textContent = match[1];
          mark.appendChild(name);
          mark.appendChild(suffix);
          frag.appendChild(mark);
        } else {
          var brand = document.createElement("span");
          brand.className = "rovgo-brand rovgo-brand-text";
          brand.setAttribute("dir", "ltr");
          brand.appendChild(document.createTextNode("ROVGO"));
          var square = document.createElement("span");
          square.className = "rovgo-square";
          square.setAttribute("aria-hidden", "true");
          brand.appendChild(square);
          frag.appendChild(brand);
        }
        last = match.index + match[0].length;
      }
      if (!changed) return;
      if (last < source.length) frag.appendChild(document.createTextNode(source.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function readLang() {
    try {
      var params = new URLSearchParams(window.location.search);
      var fromQuery = String(params.get("lang") || "").slice(0, 2).toLowerCase();
      if (LANGS.indexOf(fromQuery) !== -1) return fromQuery;
    } catch (err) {}
    return "de";
  }

  function setInstalledState() {
    var btn = document.getElementById("appInstallBtn");
    var note = document.getElementById("appInstalledNote");
    if (!isStandalone()) return;
    if (btn) btn.hidden = true;
    if (note) note.hidden = false;
  }

  function showIosSteps() {
    var steps = document.getElementById("appIosSteps");
    if (steps && isIos()) steps.hidden = false;
  }

  function setupPlaySlot() {
    var cfg = window.ROVGO_APP_CONFIG || {};
    var url = String(cfg.playStoreUrl || "").trim();
    var slot = document.getElementById("appPlaySlot");
    var link = document.getElementById("appPlayLink");
    if (!slot || !link || !url) return;
    link.href = url;
    slot.hidden = false;
  }

  function onInstallClick() {
    if (isStandalone()) return;
    if (deferredPrompt && !isIos()) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.finally(function () {
        deferredPrompt = null;
      });
      return;
    }
    if (isIos()) {
      showIosSteps();
      return;
    }
    var hint = document.getElementById("appInstallHint");
    if (hint) hint.hidden = false;
  }

  function bind() {
    applyLang(readLang());
    setInstalledState();
    showIosSteps();
    setupPlaySlot();

    document.querySelectorAll("#appLangBar button[data-lang], #appLangPopup button[data-lang]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyLang(btn.getAttribute("data-lang"));
      });
    });
    var more = document.getElementById("appMoreLangBtn");
    var popup = document.getElementById("appLangPopup");
    if (more && popup) {
      more.addEventListener("click", function () {
        popup.style.display = popup.style.display === "grid" ? "none" : "grid";
      });
    }

    var installBtn = document.getElementById("appInstallBtn");
    if (installBtn) installBtn.addEventListener("click", onInstallClick);

    window.addEventListener("beforeinstallprompt", function (event) {
      event.preventDefault();
      deferredPrompt = event;
    });
    window.addEventListener("appinstalled", function () {
      deferredPrompt = null;
      setInstalledState();
      var note = document.getElementById("appInstalledNote");
      var btn = document.getElementById("appInstallBtn");
      if (btn) btn.hidden = true;
      if (note) note.hidden = false;
    });

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
