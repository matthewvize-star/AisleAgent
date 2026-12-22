const CACHE = "tesco-shop-guide-v22";
const EXTERNAL_CACHE = "shoppinghelper-network-v2";
const ASSETS = [
  "./",
  "./index.html",
  "./c.js",
  "./shopping-core.js",
  "./offline-data.js",
  "./product-catalog.js",
  "./photo-ocr.js",
  "./manifest.json"
];

const CACHED_EXTERNAL_HOSTS = new Set([
  "world.openfoodfacts.org",
  "search.openfoodfacts.org",
  "images.openfoodfacts.org",
  "www.themealdb.com",
  "cdn.jsdelivr.net",
  "storage.googleapis.com"
]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE && key !== EXTERNAL_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const requestUrl = new URL(event.request.url);

  // Local shell & assets – cache-first with background update (instant offline)
  if (requestUrl.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(event.request, { ignoreSearch: true });
        if (cached) {
          // Stale-while-revalidate: refresh in background
          event.waitUntil(
            fetch(event.request)
              .then((response) => {
                if (response && response.ok) {
                  cache.put(event.request, response.clone());
                }
              })
              .catch(() => {})
          );
          return cached;
        }
        try {
          const response = await fetch(event.request);
          if (response && response.ok) {
            try {
              await cache.put(event.request, response.clone());
            } catch (_) {}
          }
          return response;
        } catch (_) {
          if (event.request.mode === "navigate") {
            const fallback = await cache.match("./index.html");
            if (fallback) return fallback;
          }
          return Response.error();
        }
      })()
    );
    return;
  }

  // Selected external hosts – network with cache fallback + size-bounded store
  if (!CACHED_EXTERNAL_HOSTS.has(requestUrl.hostname)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(EXTERNAL_CACHE);
      try {
        const response = await fetch(event.request);
        if (response && (response.ok || response.type === "opaque")) {
          try {
            await cache.put(event.request, response.clone());
            const keys = await cache.keys();
            if (keys.length > 80) {
              await Promise.all(keys.slice(0, keys.length - 80).map((k) => cache.delete(k)));
            }
          } catch (_) {}
        }
        return response;
      } catch (_) {
        const cached = await cache.match(event.request);
        return cached || Response.error();
      }
    })()
  );
});
