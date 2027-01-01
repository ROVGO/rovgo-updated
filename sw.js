/* ROVGO PWA shell — network-first, never cache APIs or POSTs. */
const CACHE = "rovgo-v31-pwa";
const PRECACHE = [
  "/",
  "/offline",
  "/app",
  "/remote",
  "/app-qr.svg",
  "/icons/app-home-390.png",
  "/rovgo-app-page.js",
  "/manifest.webmanifest",
  "/manifest.json",
  "/rovgo-ds.css",
  "/i18n.js",
  "/countries.js",
  "/pricingConfig.js",
  "/efz-eba-data.js",
  "/rovgo-homepage.js",
  "/rovgo-live-update.js",
  "/rovgo-pwa.js",
  "/rovgo-engine.js",
  "/rovgo-v4-final.js",
  "/rovgo-v5-engine.js",
  "/rovgo-v6-hypergrowth.js",
  "/rovgo-v7-enterprise.js",
  "/favicon.svg",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-512-maskable.png",
  "/icons/icon-monochrome.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon-32.png",
  "/icons/favicon-16.png",
  "/icons/rovgo-logo.svg",
  "/icons/rovgo-monogram.svg"
];

self.addEventListener("install", function(event) {
  event.waitUntil(
    caches.open(CACHE).then(function(cache) {
      return cache.addAll(PRECACHE);
    }).then(function() {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.filter(function(key) {
        return key !== CACHE;
      }).map(function(key) {
        return caches.delete(key);
      }));
    }).then(function() {
      return self.clients.claim();
    })
  );
});

function isHtmlRequest(request, url) {
  if (request.mode === "navigate") return true;
  const path = url.pathname || "";
  if (path === "/" || path === "/app" || path === "/offline" || path.endsWith(".html")) return true;
  const accept = request.headers.get("Accept") || "";
  return accept.indexOf("text/html") !== -1;
}

function isStaticAsset(url) {
  const path = url.pathname || "";
  return path.endsWith(".css")
    || path.endsWith(".js")
    || path.endsWith(".png")
    || path.endsWith(".svg")
    || path.endsWith(".jpg")
    || path.endsWith(".webp")
    || path.endsWith(".woff2")
    || path.endsWith(".webmanifest")
    || path === "/manifest.json"
    || path.indexOf("/icons/") === 0;
}

function shouldBypass(request, url) {
  if (request.method !== "GET") return true;
  if (url.origin !== self.location.origin) return true;
  const path = url.pathname || "";
  if (path.indexOf("/api/") === 0 || path === "/api") return true;
  if (path.indexOf("/functions/") === 0) return true;
  if (path.indexOf("/admin") === 0) return true;
  if (path === "/dashboard" || path.indexOf("/dashboard/") === 0) return true;
  if (path === "/mcp" || path.indexOf("/mcp/") === 0) return true;
  if (path.indexOf("/partner/portal") === 0) return true;
  if (path.indexOf("/appointments/") === 0) return true;
  if (path.indexOf("/anfrage/") === 0) return true;
  return false;
}

function offlineFallback() {
  return caches.match("/offline").then(function(offline) {
    return offline || caches.match("/");
  });
}

self.addEventListener("fetch", function(event) {
  const req = event.request;
  let url;
  try {
    url = new URL(req.url);
  } catch (err) {
    return;
  }
  if (shouldBypass(req, url)) return;

  if (isHtmlRequest(req, url)) {
    event.respondWith(
      fetch(req).then(function(res) {
        const copy = res.clone();
        caches.open(CACHE).then(function(cache) {
          cache.put(req, copy);
        }).catch(function() {});
        return res;
      }).catch(function() {
        return caches.match(req).then(function(cached) {
          if (cached) return cached;
          return caches.match("/").then(function(home) {
            return home || offlineFallback();
          });
        }).then(function(cached) {
          return cached || offlineFallback();
        });
      })
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE).then(function(cache) {
        return cache.match(req).then(function(cached) {
          return fetch(req, { cache: "no-cache" }).then(function(res) {
            if (res && res.ok) {
              return cache.put(req, res.clone()).then(function() {
                return res;
              }, function(error) {
                console.warn("ROVGO offline cache update failed:", error);
                return res;
              });
            }
            return res;
          }).catch(function() {
            return cached;
          });
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(req).catch(function() {
      return caches.match(req);
    })
  );
});
