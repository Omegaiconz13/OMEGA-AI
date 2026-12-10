/* Omega AI PWA shell. API and SSE traffic is deliberately left on the network. */
const CACHE_NAME = "omega-ai-shell-v2";
const SHELL = [
  "/",
  "/index.html",
  "/manifest.json",
  "/pwa-192.png",
  "/pwa-512.png",
  "/pwa-maskable-512.png",
];
const STATIC_FILE = /\.(?:js|css|woff2?|png|jpe?g|webp|svg|ico|json|webmanifest)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // One missing optional asset must not make the whole PWA un-installable.
      await Promise.all(SHELL.map((path) => cache.add(path).catch(() => undefined)));
      await self.skipWaiting();
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // The FastAPI proxy, including its SSE stream and one-shot auth tickets, must
  // always go to the network and must never be served from the shell cache.
  if (url.pathname === "/backend" || url.pathname.startsWith("/backend/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", copy));
          }
          return response;
        })
        .catch(async () =>
          (await caches.match("/index.html")) ||
          (await caches.match("/")) ||
          new Response("Omega AI is offline.", { status: 503, headers: { "content-type": "text/plain" } })
        ),
    );
    return;
  }

  // Vite emits content-hashed assets, so cache-first is safe for these. API
  // paths have no static extension and are left entirely to the network.
  if (url.pathname.startsWith("/assets/") || STATIC_FILE.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});