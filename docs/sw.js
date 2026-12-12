const CACHE_NAME = "vagapulse-v3-shell-v6";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.json",
  "./icon.svg",
  "./apple-touch-icon.png",
  "./js/app.js",
  "./js/ats.js",
  "./js/nlp.js",
  "./js/matcher.js",
  "./js/career_copilot.js",
  "./js/application_engine.js",
  "./js/ui/modal_a11y.js",
  "./js/ui/dom_utils.js",
  "./js/ui/career_radar.js",
  "./js/core/master_profile.js",
  "./js/core/platform_v3.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first com fallback para cache offline (sempre entrega versão mais nova quando online)
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.ok && resp.type === "basic") {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(() => caches.match(req))
  );
});
