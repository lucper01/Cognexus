const CACHE = "cognexus-pwa-621";
const CDN =
  "https://cdn.jsdelivr.net/npm/cytoscape@3.30.4/dist/cytoscape.min.js";
const assets = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./install.js",
  "./sync.js",
  "./research.css",
  "./research.js",
  "./exchange.js",
  "./cognexus-bridge/main.js",
  "./cognexus-bridge/manifest.json",
  "./vault.js",
  "./connections.css",
  "./connections.js",
  "./studio.js",
  "./studio.css",
  "./sample.js",
  "./analysis.js",
  "./scene.js",
  "./sources.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./mask-180.png",
  "./mask-512.png",
];
const files = new Set(
  assets.map((path) => new URL(path, self.registration.scope).href),
);
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(
        assets.map((path) => new Request(path, { cache: "reload" })),
      );
      // Keep the main map available even if the optional advanced editor CDN is offline.
      try {
        const response = await fetch(CDN, {
          credentials: "omit",
          signal: AbortSignal.timeout(8000),
        });
        if (response.ok) await cache.put(CDN, response);
      } catch {}
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("cognexus-") && k !== CACHE)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (
    req.method !== "GET" ||
    req.headers.has("Zotero-API-Key") ||
    req.cache === "no-store"
  )
    return;
  const url = new URL(req.url);
  const external = req.url === CDN;
  if (!external && url.origin !== self.location.origin) return;
  if (!external) url.search = "";
  if (!external && !files.has(url.href)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(url.href);
      if (cached) return cached;
      const response = await fetch(req);
      if (external && response.ok) await cache.put(CDN, response.clone());
      return response;
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data === "zotero-cache-policy")
    event.ports[0]?.postMessage("bypass");
});

