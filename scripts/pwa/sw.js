// export-pages.mjs supplies the release ID and the integrity of each exported resource.
const scope = self.registration.scope;
const prefix = "wtg:" + scope + ":";
const shell = prefix + release;
const artwork = prefix + "art";
const index = new URL("index.html", scope).href;
const resources = new Map(Object.keys(assets).map(name => [
  new URL(name, scope).href, name.startsWith("art-") ? artwork : shell,
]));

// This application loads all game code and artwork up front. Claim future
// navigations only after the complete release has passed its integrity checks.
// Existing games stay in memory until the page itself is ready to reload.
async function install() {
  const page = await caches.open(shell);
  const art = await caches.open(artwork);
  try {
    // Process packs one at a time on phones. Content-addressed packs survive
    // app updates and can reuse the browser's HTTP cache on first install.
    for (const [name, integrity] of Object.entries(assets)) {
      const url = new URL(name, scope).href;
      const immutable = resources.get(url) === artwork;
      if (immutable && await art.match(url)) continue;
      const response = await fetch(url === index ? scope : url, {
        integrity, cache: immutable ? "force-cache" : "no-cache",
      });
      if (!response.ok) throw new Error("Cannot cache " + name);
      await (immutable ? art : page).put(url, response);
    }
    await self.skipWaiting();
  } catch (error) {
    await caches.delete(shell);
    throw error;
  }
}

async function activate() {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== shell && key !== artwork) await caches.delete(key);
  }
  const art = await caches.open(artwork);
  for (const request of await art.keys()) {
    if (!resources.has(request.url)) await art.delete(request);
  }
  await self.clients.claim();
}

self.addEventListener("install", event => event.waitUntil(install()));
self.addEventListener("activate", event => event.waitUntil(activate()));
self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  let key = request.url;
  if (request.mode === "navigate") {
    const url = new URL(key);
    url.search = "";
    if (url.href === scope || url.href === index) key = index;
  }
  const cacheName = resources.get(key);
  // Pass through the online lobby, APK update checks and every unrelated URL.
  if (!cacheName) return;
  event.respondWith(caches.match(key, { cacheName }).then(hit => hit || fetch(request)));
});
