// Fresh files when online, the saved copy when offline or on a slow connection.
const CACHE = 'yankospend-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'shapes.js', 'manifest.webmanifest',
  'fonts/unbounded-latin.woff2', 'fonts/unbounded-cyrillic.woff2', 'fonts/onest-latin.woff2', 'fonts/onest-latin-ext.woff2', 'fonts/onest-cyrillic.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-180.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('yankospend-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(e.request, { ignoreSearch: true });
    if (saved && /\.(woff2|png)$/.test(url.pathname)) return saved;
    const fresh = fetch(url.href, { cache: 'no-cache' }).then((r) => {
      if (r.ok) e.waitUntil(cache.put(url.origin + url.pathname, r.clone()));
      return r;
    });
    if (!saved) return fresh;
    fresh.catch(() => {});
    const slow = new Promise((done) => setTimeout(done, 2500, saved));
    return Promise.race([fresh.then((r) => (r.ok ? r : saved)).catch(() => saved), slow]);
  })());
});
