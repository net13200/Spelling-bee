/* Offline support. The game's files are cached on install; the voice packs are
 * kept by js/voice.js in their own cache ("hebrew-voice"), which survives updates. */
const CACHE = "secret-word-v3";
const VOICE = "hebrew-voice";
const SHELL = [
  "./",
  "index.html",
  "css/app.css",
  "js/words.js",
  "js/audio.js",
  "js/store.js",
  "js/app.js",
  "js/splash.js",
  "js/voice.js",
  "js/player.js",
  "voice/clips.json",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
  "fonts/noto-sans-hebrew-hebrew.woff2",
  "fonts/noto-sans-hebrew-latin.woff2",
  "fonts/baloo2-sugigames.woff2",
];

self.addEventListener("install", (e) => {
  // "reload": from the site itself, never a file of the last version from the browser's cache.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== VOICE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, so a new version shows up as soon as it's online; the cache
// answers when offline. Voice packs and the "?now" list are js/voice.js's own.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.endsWith(".pack") || url.search === "?now") return;
  if (url.pathname.endsWith("/listen.html")) return e.respondWith(fetch(url, { cache: "no-cache" }));
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
