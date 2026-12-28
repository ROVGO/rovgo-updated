/* ROVGO PWA shell — network-first HTML/JS, never intercept form posts. */
const CACHE = "rovgo-v12-growth-engine";
const PRECACHE = ["/", "/index.html", "/manifest.json", "/icon-192.png", "/icon-512.png", "/icon.svg", "/favicon.svg", "/rovgo-v4-final.js", "/rovgo-v5-engine.js", "/rovgo-v6-hypergrowth.js", "/rovgo-v7-enterprise.js", "/rovgo-homepage.js", "/rovgo-engine.js", "/i18n.js", "/countries.js", "/pricingConfig.js"];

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
        return key !== CACHE && (key.indexOf("rovgo-v") === 0 || key !== CACHE);
      }).map(function(key) {
        return caches.delete(key);
      }));
    }).then(function() {
      return self.clients.claim();
    })
  );
});

function isHtmlOrJs(request, url) {
  if (request.mode === "navigate") return true;
  const path = url.pathname || "";
  if (path === "/" || path.endsWith(".html") || path.endsWith(".js")) return true;
  const accept = request.headers.get("Accept") || "";
  return accept.indexOf("text/html") !== -1;
}

self.addEventListener("fetch", function(event) {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req).then(function(res) {
      const copy = res.clone();
      caches.open(CACHE).then(function(cache) { cache.put(req, copy); }).catch(function() {});
      return res;
    }).catch(function() {
      return caches.match(req).then(function(cached) {
        if (cached) return cached;
        if (isHtmlOrJs(req, url)) return caches.match("/");
        return caches.match(req);
      });
    })
  );
});
