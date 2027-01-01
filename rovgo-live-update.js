(function () {
  if (!("serviceWorker" in navigator)) return;

  var dirty = false;
  var hadController = Boolean(navigator.serviceWorker.controller);
  function markDirty(event) {
    var target = event.target;
    if (target && ((target.matches && target.matches("input, textarea, select")) || target.isContentEditable)) dirty = true;
  }
  document.addEventListener("input", markDirty, true);
  document.addEventListener("change", markDirty, true);

  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (!hadController) {
      hadController = true;
      return;
    }
    if (dirty) {
      window.dispatchEvent(new Event("rovgo-sw-updated"));
      return;
    }
    if (window.__rovgoReloading) return;
    window.__rovgoReloading = true;
    window.location.reload();
  });

  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(function (registration) {
    function checkForUpdate() {
      if (document.visibilityState === "hidden" || navigator.onLine === false) return;
      registration.update().catch(function (error) {
        console.warn("ROVGO update check failed:", error);
      });
    }
    window.setInterval(checkForUpdate, 30000);
    document.addEventListener("visibilitychange", checkForUpdate);
  }).catch(function (error) {
    console.warn("ROVGO service worker registration failed:", error);
  });
})();
