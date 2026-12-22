/* Generated with the exact production asset list by scripts/build_pwa.mjs. */
const prefix = 'jafang-shell-';
const cacheName = prefix + '__SHELL_VERSION__';
const files = __SHELL_ASSETS__;
const scope = self.registration.scope;
const urls = files.map(file => new URL(file,scope).href);
const shell = new URL('index.html',scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Installation is atomic: a failed download never replaces the old worker.
    try { await cache.addAll(urls.map(url => new Request(url,{cache:'reload'}))); }
    catch (error) { await caches.delete(cacheName); throw error; }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(scope)) return;
  // Dictionary is handled by the app so only checksum-validated data is persisted.
  if (req.mode === 'navigate') {
    const path = new URL(req.url).pathname;
    if (path !== new URL(scope).pathname && path !== new URL(shell).pathname) return;
    event.respondWith(caches.open(cacheName).then(cache => cache.match(shell)).then(hit => hit || fetch(req)));
  } else if (urls.includes(req.url)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(req)).then(hit => hit || fetch(req)));
  }
});
