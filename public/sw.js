// Rehmat Lawn Mowers - Offline PWA & Network-First Navigation Service Worker
const CACHE_NAME = 'rehmat-erp-cache-v3';

// Essential static shell assets to cache on install
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/favicon.svg',
  '/version.json'
];

// Never run service worker caching on localhost or development servers
const isLocal =
  self.location.hostname === 'localhost' ||
  self.location.hostname === '127.0.0.1' ||
  self.location.hostname === '[::1]' ||
  self.location.hostname.endsWith('.local');

if (isLocal) {
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(() => self.registration.unregister())
        .then(() => self.clients.claim())
    );
  });
}

self.addEventListener('install', (event) => {
  if (isLocal) return;
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_URLS).catch((err) => {
        console.warn('[SW] Pre-caching partial warning:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  if (isLocal) return;
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            console.log('[SW] Clearing old cache:', name);
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // 0. Completely bypass any intercept on localhost
  if (isLocal) return;

  const req = event.request;
  const url = new URL(req.url);

  // 1. Never cache Firebase, Google APIs, Auth, API calls, or Vite development modules
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.includes('/src/') ||
    url.pathname.includes('/node_modules/') ||
    url.search.includes('t=') ||
    url.search.includes('import') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('google.com') ||
    url.hostname.includes('gstatic.com') ||
    url.pathname.includes('/api/') ||
    req.method !== 'GET'
  ) {
    return;
  }

  // 2. Always fetch version.json with fresh network (bypass cache) so update check is 100% accurate
  if (url.pathname.endsWith('version.json')) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
    return;
  }

  // 3. HTML Navigation requests: Network-First so new deployments never serve stale chunk hashes!
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((freshResponse) => {
          if (freshResponse && freshResponse.status === 200) {
            const ct = freshResponse.headers.get('content-type') || '';
            if (ct.includes('text/html')) {
              const clone = freshResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone));
            }
          }
          return freshResponse;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // 4. Static Assets (JS, CSS, Images, Fonts): Cache-First, never caching HTML error/fallback pages as JS/CSS
  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(req).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const ct = networkResponse.headers.get('content-type') || '';
          const isCodeAsset = url.pathname.endsWith('.js') || url.pathname.endsWith('.mjs') || url.pathname.endsWith('.css');
          if (!(isCodeAsset && ct.includes('text/html'))) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
        }
        return networkResponse;
      }).catch(() => caches.match(req));
    })
  );
});

// Allow client app to trigger instant update on button click
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

