// UniFix service worker: keeps the app shell available offline so members can open
// the app and write a draft report without a connection. API responses are never cached.
const CACHE = 'unifix-__BUILD_VERSION__';
const SHELL = ['/', '/index.html', '/app.js', '/api.js', '/i18n.js', '/ui.js', '/dialogs.js', '/auth.js', '/analytics.js', '/quality-ui.js', '/i18n-quality.js', '/home.js', '/i18n-home.js',
  '/runtime-config.js', '/style.css', '/dialogs.css', '/auth.css', '/symbol.png', '/icon-192.png', '/manifest.webmanifest'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('unifix-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // Network first, so deployments show up immediately; the cache is the offline fallback.
  event.respondWith(fetch(request).then(response => {
    if (response.ok && SHELL.includes(url.pathname)) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') return caches.match('/index.html');
    return Response.error();
  }));
});
