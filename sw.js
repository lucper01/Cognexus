const CACHE = "cognexus-v32a";
const LOCAL_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./sync.js","./studio.js","./studio.css","./sample.js","./analysis.js","./scene.js","./sources.js",
  "./manifest.webmanifest",
  "./icon.svg"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(LOCAL_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("cognexus-") && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url); if(url.origin !== self.location.origin && url.hostname !== "cdn.jsdelivr.net")return;
  if (event.request.method !== "GET" || event.request.headers.has("Zotero-API-Key") || new URL(event.request.url).hostname === "api.zotero.org" || event.request.cache === "no-store") return;
  event.respondWith(
    caches.match(event.request).then(cached => {
      const network = fetch(event.request)
        .then(response => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE).then(cache => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
self.addEventListener('message', event=>{
  if(event.data==='zotero-cache-policy')event.ports[0]?.postMessage('bypass');
});





