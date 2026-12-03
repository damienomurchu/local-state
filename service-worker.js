const CACHE = "local-state-v13";
const ASSETS = ["./", "./index.html", "./styles.css", "./icon.svg", "./manifest.webmanifest", "./src/app.js", "./src/commands.js", "./src/model.js", "./src/storage.js"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("local-state-") && key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin ||
      !ASSETS.some((asset) => new URL(asset, self.registration.scope).href === url.href)) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (!response.ok) return response;
        return caches.open(CACHE).then((cache) => cache.put(event.request, response.clone())).then(() => response);
      })
      .catch(() => caches.match(event.request).then((cached) => cached ?? Response.error())),
  );
});
