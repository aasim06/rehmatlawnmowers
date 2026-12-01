// Rehmat Lawn Mowers - Full Offline PWA & Network-First Navigation Service Worker
const CACHE_NAME = 'rehmat-erp-cache-v4';

// Automatically populated with all built JS/CSS/fonts/images at build time by scripts/inject-sw-assets.mjs
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/favicon.svg'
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
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((assetUrl) =>
            cache.add(new Request(assetUrl, { cache: 'reload' })).catch((err) => {
              console.warn('[SW] Pre-cache skipped asset:', assetUrl, err);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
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

  // 3. HTML Navigation requests: Network-First when online (2.5s timeout), instant offline cache fallback!
  if (req.mode === 'navigate') {
    const fetchWithTimeout = (request, ms = 2500) =>
      Promise.race([
        fetch(request, { cache: 'no-store' }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('nav-timeout')), ms))
      ]);

    event.respondWith(
      (async () => {
        try {
          if (typeof self.navigator !== 'undefined' && self.navigator.onLine === false) {
            throw new Error('offline');
          }
          const freshResponse = await fetchWithTimeout(req);
          if (freshResponse && freshResponse.status === 200) {
            const ct = freshResponse.headers.get('content-type') || '';
            if (ct.includes('text/html')) {
              const clone = freshResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone));
            }
          }
          return freshResponse;
        } catch {
          const cachedHtml =
            (await caches.match('/index.html', { ignoreSearch: true })) ||
            (await caches.match('/', { ignoreSearch: true })) ||
            (await caches.match(req, { ignoreSearch: true }));
          if (cachedHtml) return cachedHtml;
          return new Response('Offline — please reconnect once to finish caching.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain' }
          });
        }
      })()
    );
    return;
  }

  // 4. Static Assets (JS, CSS, Images, Fonts): Cache-First, never caching HTML fallback pages as JS/CSS
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const ct = networkResponse.headers.get('content-type') || '';
            const isCodeAsset = url.pathname.endsWith('.js') || url.pathname.endsWith('.mjs') || url.pathname.endsWith('.css');
            if (!(isCodeAsset && ct.includes('text/html'))) {
              const clone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
            }
          }
          return networkResponse;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }));
    })
  );
});

// Allow client app to trigger instant update on button click
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

