/* ROVGO PWA shell — strict network-first HTML/JS/CSS, never intercept form posts. */
const CACHE = "rovgo-v16-homepage-ds";
const PRECACHE = ["/", "/index.html", "/manifest.json", "/icon-192.png", "/icon-512.png", "/icon.svg", "/favicon.svg", "/rovgo-v4-final.js", "/rovgo-v5-engine.js", "/rovgo-v6-hypergrowth.js", "/rovgo-v7-enterprise.js", "/rovgo-homepage.js", "/rovgo-engine.js", "/i18n.js", "/countries.js", "/pricingConfig.js", "/efz-eba-data.js", "/rovgo-ds.css"];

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

function isNetworkFirst(request, url) {
  if (request.mode === "navigate") return true;
  const path = url.pathname || "";
  if (path === "/" || path.endsWith(".html") || path.endsWith(".js") || path.endsWith(".css")) return true;
  const accept = request.headers.get("Accept") || "";
  return accept.indexOf("text/html") !== -1;
}

self.addEventListener("fetch", function(event) {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const networkFirst = isNetworkFirst(req, url);
  event.respondWith(
    fetch(req).then(function(res) {
      const copy = res.clone();
      caches.open(CACHE).then(function(cache) { cache.put(req, copy); }).catch(function() {});
      return res;
    }).catch(function() {
      return caches.match(req).then(function(cached) {
        if (cached) return cached;
        if (networkFirst) return caches.match("/");
        return caches.match(req);
      });
    })
  );
});
