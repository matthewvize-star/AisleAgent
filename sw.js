const CACHE = "aislemate-v138";
const EXTERNAL_CACHE = "aislemate-network-v1";
const FOOD_PHOTOS = [
  "./assets/food/baked-mostaccioli.jpg",
  "./assets/food/bbq-chicken-sweet-potatoes.jpg",
  "./assets/food/beef-stew-dumplings.jpg",
  "./assets/food/butter-chicken-masala.jpg",
  "./assets/food/cacio-e-pepe.jpg",
  "./assets/food/carbonara.jpg",
  "./assets/food/chicken-fajitas.jpg",
  "./assets/food/chicken-kiev-chips-peas.jpg",
  "./assets/food/chicken-leek-pie.jpg",
  "./assets/food/chicken-stir-fry.jpg",
  "./assets/food/chilli-con-carne.jpg",
  "./assets/food/chorizo-chickpea-stew.jpg",
  "./assets/food/cottage-pie.jpg",
  "./assets/food/crispy-pitta-pizzas.jpg",
  "./assets/food/falafel-flatbreads.jpg",
  "./assets/food/fish-and-chips.jpg",
  "./assets/food/fish-fingers-chips-peas.jpg",
  "./assets/food/full-english-breakfast.jpg",
  "./assets/food/gnocchi-mushroom-bake.jpg",
  "./assets/food/jacket-potatoes.jpg",
  "./assets/food/lasagne.jpg",
  "./assets/food/lemon-herb-roast-chicken.jpg",
  "./assets/food/mac-and-cheese.jpg",
  "./assets/food/margherita-pizza.jpg",
  "./assets/food/meatball-garlic-bread-bake.jpg",
  "./assets/food/moussaka.jpg",
  "./assets/food/oven-bang-bang-chicken.jpg",
  "./assets/food/paprika-marry-me-chicken.jpg",
  "./assets/food/roast-chicken-dinner.jpg",
  "./assets/food/sausage-and-mash.jpg",
  "./assets/food/shepherds-pie.jpg",
  "./assets/food/spaghetti-bolognese.jpg",
  "./assets/food/sweet-and-sour-chicken.jpg",
  "./assets/food/toad-in-the-hole.jpg",
  "./assets/food/tomato-soup.jpg",
  "./assets/food/tuna-pasta-bake.jpg"
];
const ASSETS = ["./", "./index.html", "./household-sync.js", "./c.js", "./live-scan.js", "./recipe-access.js", "./aislemate-features.js", "./weekly-nudges.js", "./shopping-core.js", "./offline-data.js", "./product-catalog.js", "./assets/add-product.js", "./prices.js", "./photo-ocr.js", "./paddle-ocr.js", "./monetization-config.js", "./manifest.json", "./logo.svg", "./branding/favicon.svg", "./favicon.ico", "./assets/favicon.png", "./assets/hero-aisles.jpg", "./assets/icon.png", "./assets/icon-192.png", "./assets/icon-512.png", "./assets/icon-512-maskable.png", "./assets/apple-touch-icon.png", "./assets/og-share.png", "./privacy-policy.html", "./terms-of-service.html", ...FOOD_PHOTOS];
const CACHED_EXTERNAL_HOSTS = new Set([
  "world.openfoodfacts.org",
  "images.openfoodfacts.org",
  "images.pexels.com",
  "images.unsplash.com",
  "cdn.jsdelivr.net",
  "storage.googleapis.com",
  "thumb.wikimedia.org",
  "upload.wikimedia.org",
  "cdn.prod.website-files.com",
  "burst.shopifycdn.com"
]);
// Never intercept or cache Google Ads, AdMob, UMP consent, or Play endpoints.
const NEVER_CACHE_HOST_SUFFIXES = [
  "doubleclick.net",
  "googlesyndication.com",
  "googleadservices.com",
  "adservice.google.com",
  "fundingchoicesmessages.google.com",
  "googleapis.com",
  "gstatic.com"
];

function isNeverCacheHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  if (host === "storage.googleapis.com") return false;
  return NEVER_CACHE_HOST_SUFFIXES.some(suffix => host === suffix || host.endsWith("." + suffix));
}

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => Promise.all(ASSETS.map(url => cache.add(url).catch(() => undefined)))));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE && key !== EXTERNAL_CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) {
    if (isNeverCacheHost(requestUrl.hostname) || !CACHED_EXTERNAL_HOSTS.has(requestUrl.hostname)) return;
    event.respondWith((async()=>{
      const cache=await caches.open(EXTERNAL_CACHE);
      try{
        const response=await fetch(event.request);
        if(response.ok||response.type==="opaque"){
          try{
            await cache.put(event.request,response.clone());
            const keys=await cache.keys();
            if(keys.length>100)await Promise.all(keys.slice(0,keys.length-100).map(key=>cache.delete(key)))
          }catch(error){console.warn("External response could not be cached",error)}
        }
        return response
      }catch(error){
        const cached=await cache.match(event.request);
        if(cached)return cached;
        return Response.error()
      }
    })());
    return
  }
  if (
    requestUrl.pathname === "/tts" ||
    requestUrl.pathname === "/tts-voices" ||
    requestUrl.pathname.endsWith("/tts") ||
    requestUrl.pathname.endsWith("/tts-voices") ||
    requestUrl.pathname === "/off-search" ||
    requestUrl.pathname === "/off-prices" ||
    requestUrl.pathname.startsWith("/off-price/") ||
    requestUrl.pathname.startsWith("/off-product/") ||
    requestUrl.pathname === "/api/scrape-recipe"
  ) {
    return;
  }
  event.respondWith(
    fetch(event.request, { cache: "no-cache" }).then(async (response) => {
      if (response && response.ok && response.type === "basic") {
        try {
          const cache = await caches.open(CACHE);
          await cache.put(event.request, response.clone());
        } catch {}
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      if (event.request.mode === "navigate") {
        const fallback = await caches.match("./index.html");
        if (fallback) return fallback;
      }
      return Response.error();
    })
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const data = event.notification.data || {};
  const listId = typeof data.listId === "string" ? data.listId : "";
  const targetUrl = listId
    ? "./?openList=" + encodeURIComponent(listId)
    : "./";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clientList => {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client && "focus" in client) {
          if (listId && typeof client.postMessage === "function") {
            try { client.postMessage({ type: "aislemate-open-list", listId }); } catch {}
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
