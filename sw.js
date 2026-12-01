const APP_CACHE = 'seven-speed-shell-v1.10.0-r2';
const CACHE_PREFIX = 'seven-speed-shell-';
const MODEL_CACHE = 'seven-speed-models-v2';
const CORE_FILES = [
  './', './index.html', './changelog.html', './src/styles.css',
  './src/preferences-init.js', './src/site-preferences.js', './src/glb-utils.js', './src/feature-flags.js', './feature-flags.json',
  './src/fallback.js', './src/bootstrap.js', './src/update-register.js',
  './src/legacy-fallback.js', './src/main.js', './src/i18n.js',
  './assets/seven-speed-logo.png', './assets/seven-speed-logo-dark.png',
  './assets/favicon-light.svg', './assets/favicon-dark.svg', './assets/favicon-32.png',
  './assets/favicon.ico', './assets/site.webmanifest', './assets/car-compatibility-poster.jpg'
];

async function cacheResponse(cache, request, response) {
  if (!response?.ok || !['basic', 'default'].includes(response.type)) return;
  await cache.put(request, response.clone());
  const currentURL = new URL(request.url);
  const keys = await cache.keys();
  const previousVersions = keys.filter((key) => {
    const keyURL = new URL(key.url);
    return keyURL.pathname === currentURL.pathname && keyURL.search !== currentURL.search;
  });
  await Promise.all(previousVersions.map((key) => cache.delete(key)));
}

async function fetchAndCache(cache, request) {
  const response = await fetch(new Request(request, { cache: 'no-store' }));
  await cacheResponse(cache, request, response);
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    await Promise.all(CORE_FILES.map(async (path) => {
      try { await fetchAndCache(cache, new Request(path)); } catch { /* A partial offline shell is still useful. */ }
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

  const isModelAsset = /\/assets\/seven-speed-car(?:\.opt)?\.glb$/.test(url.pathname);
  if (isModelAsset) {
    // Cache-first for a versioned GLB URL: a new app release changes ?v= and requests a new asset.
    // Old query versions are only used as an offline fallback if the current version is absent.
    event.respondWith((async () => {
      const cache = await caches.open(MODEL_CACHE);
      const exact = await cache.match(request);
      if (exact) return exact;
      try {
        return await fetchAndCache(cache, request);
      } catch (error) {
        const previous = await cache.match(request, { ignoreSearch: true });
        if (previous) return previous;
        throw error;
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(APP_CACHE);
    try {
      const response = request.mode === 'navigate' ? await fetch(request) : await fetch(new Request(request, { cache: 'no-store' }));
      if (response?.ok && (response.type === 'basic' || response.type === 'default')) {
        try { await cacheResponse(cache, request, response); } catch { /* Network response stays usable. */ }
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
