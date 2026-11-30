const APP_CACHE = 'seven-speed-shell-v1.8.3';
const CACHE_PREFIX = 'seven-speed-shell-';
const CORE_FILES = [
  './', './index.html', './changelog.html', './src/styles.css',
  './src/preferences-init.js', './src/fallback.js', './src/bootstrap.js',
  './src/update-register.js', './src/legacy-fallback.js', './src/main.js', './src/i18n.js', './assets/seven-speed-logo.png',
  './assets/seven-speed-logo-dark.png', './assets/favicon-light.svg',
  './assets/favicon-dark.svg', './assets/favicon-32.png', './assets/favicon.ico',
  './assets/site.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    await Promise.all(CORE_FILES.map(async (path) => {
      try {
        const response = await fetch(new Request(path, { cache: 'no-store' }));
        if (response.ok) await cache.put(path, response.clone());
      } catch { /* An incomplete offline shell must not prevent activation. */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== APP_CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.endsWith('/sw.js')) return;
  event.respondWith((async () => {
    const cache = await caches.open(APP_CACHE);
    try {
      // Navigation requests keep their browser-created Request; rebuilding a
      // navigation Request in script can be rejected by some engines.
      const networkResponse = request.mode === 'navigate'
        ? await fetch(request)
        : await fetch(new Request(request, { cache: 'no-store' }));
      const response = networkResponse;
      if (response && response.ok && (response.type === 'basic' || response.type === 'default')) {
        try { await cache.put(request, response.clone()); } catch { /* Cache quota is optional; network still succeeds. */ }
      }
      return response;
    } catch (error) {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const offlineShell = await cache.match('./index.html');
        if (offlineShell) return offlineShell;
      }
      throw error;
    }
  })());
});
