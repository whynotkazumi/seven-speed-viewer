const APP_CACHE = 'seven-speed-shell-v1.9.0';
const CACHE_PREFIX = 'seven-speed-shell-';
const MODEL_CACHE = 'seven-speed-models-v1';
const CORE_FILES = [
  './', './index.html', './changelog.html', './src/styles.css',
  './src/preferences-init.js', './src/site-preferences.js', './src/glb-utils.js', './src/feature-flags.js', './feature-flags.json',
  './src/fallback.js', './src/bootstrap.js', './src/update-register.js',
  './src/legacy-fallback.js', './src/main.js', './src/i18n.js',
  './assets/seven-speed-logo.png', './assets/seven-speed-logo-dark.png',
  './assets/favicon-light.svg', './assets/favicon-dark.svg', './assets/favicon-32.png',
  './assets/favicon.ico', './assets/site.webmanifest', './assets/car-compatibility-poster.jpg'
];

async function updateCache(cache, request) {
  const response = await fetch(new Request(request, { cache: 'no-store' }));
  if (response.ok && (response.type === 'basic' || response.type === 'default')) {
    await cache.put(request, response.clone());
    if (new URL(request.url).pathname.endsWith('/assets/seven-speed-car.glb')) {
      const current = new URL(request.url);
      const oldKeys = await cache.keys();
      await Promise.all(oldKeys.filter((key) => { const old = new URL(key.url); return old.pathname === current.pathname && old.search !== current.search; }).map((key) => cache.delete(key)));
    }
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    await Promise.all(CORE_FILES.map(async (path) => {
      try { await updateCache(cache, new Request(path)); } catch { /* Offline shell may be partial. */ }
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

  if (url.pathname.endsWith('/assets/seven-speed-car.glb')) {
    const refresh = caches.open(MODEL_CACHE).then((cache) => updateCache(cache, request)).catch(() => null);
    event.waitUntil(refresh);
    event.respondWith((async () => {
      const cache = await caches.open(MODEL_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await refresh;
      if (response) return response;
      throw new TypeError('The GLB model is unavailable from network and cache.');
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(APP_CACHE);
    try {
      const response = request.mode === 'navigate' ? await fetch(request) : await fetch(new Request(request, { cache: 'no-store' }));
      if (response?.ok && (response.type === 'basic' || response.type === 'default')) {
        try { await cache.put(request, response.clone()); } catch { /* Network response remains usable. */ }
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
