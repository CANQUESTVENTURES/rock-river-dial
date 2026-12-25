/* Midwest Dial service worker: the app shell only.
 * Streams, archive audio, and every /api/ call always go to the network and are never stored.
 * Playback keeps using the network when the screen locks; this worker does not pause audio. */
const VERSION = "midwest-shell-v5";
const SHELL = ["/", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

function isShellRequest(request, url) {
  if (request.method !== "GET" || url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith("/api/")) return false;
  if (request.headers.has("range")) return false;
  if (request.destination === "audio" || request.destination === "video") return false;
  // Shell files have plain addresses; a query string would let the cache grow without end.
  if (request.mode !== "navigate" && url.search) return false;
  return true;
}

/** Takes the clone synchronously: the original is handed to the page right after. */
function remember(request, response) {
  if (!response.ok || response.status === 206 || response.headers.has("content-range")) return;
  const copy = response.clone();
  void caches.open(VERSION).then((cache) => cache.put(request, copy));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (!isShellRequest(request, url)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Only the dial itself is the offline page; About or Classifieds must not take its place.
          if (url.pathname === "/" && !response.redirected) remember(new Request("/"), response);
          return response;
        })
        .catch(async () => (await caches.match("/")) ?? Response.error()),
    );
    return;
  }

  // Fingerprinted build files never change: cache first. Other shell files: refresh in the background.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((response) => {
            remember(request, response);
            return response;
          }),
      ),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((hit) => {
      const refresh = fetch(request)
        .then((response) => {
          remember(request, response);
          return response;
        })
        .catch(() => hit);
      return hit ?? refresh;
    }),
  );
});
