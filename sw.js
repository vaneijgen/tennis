// Service Worker voor TENNIS OP WOENSDAG (PWA cache + Web Push voor Android & iOS)
const CACHE_NAME = 'de-beekers-v65';
const FONT_CACHE_NAME = 'de-beekers-fonts-v1';
const FETCH_TIMEOUT_MS = 3500;
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/logo-beekers.png',
  './assets/apple-touch-icon.png',
  './assets/icon-192.png',
  './assets/icon-192-maskable.png',
  './assets/icon-512.png',
  './assets/icon-512-maskable.png',
  './css/styles.css',
  './js/app.js',
  './js/config.js',
  './js/store.js',
  './js/shuffler.js',
  './js/fantasy.js',
  './js/matchScore.js',
  './js/stats.js',
  './js/share.js',
  './js/data/defaultData.js',
  './js/controllers/auth.js',
  './js/controllers/casualMatches.js',
  './js/controllers/interclub.js',
  './js/ui/icons.js',
  './js/ui/utils.js',
  './js/ui/router.js',
  './js/ui/swipeClose.js',
  './js/ui/views.js',
  './js/ui/modals.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          CORE_ASSETS.map(async (url) => {
            const response = await fetch(new Request(url, { cache: 'reload' }));
            if (!response.ok) throw new Error(`Precache failed for ${url}: ${response.status}`);
            await cache.put(url, response);
          })
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== FONT_CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(request, timeoutMs = FETCH_TIMEOUT_MS, options = {}) {
  if (typeof AbortController === 'undefined') return fetch(request, options);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Cache Google Fonts (stale-while-revalidate) voor consistente offline typografie
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then((cache) =>
        cache.match(event.request).then((cached) => {
          const network = fetch(event.request)
            .then((res) => {
              if (res && res.ok) cache.put(event.request, res.clone());
              return res;
            })
            .catch(() => cached);
          return cached || network;
        })
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Network-first met cache:'no-cache' (omzeilt GitHub Pages 10m HTTP-cache) + korte timeout
  event.respondWith(
    fetchWithTimeout(event.request, FETCH_TIMEOUT_MS, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

// Web Push (Android + iOS 16.4+ PWA op beginscherm)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'TENNIS OP WOENSDAG',
    body: 'Speel je woensdag mee? Zet je even op Aanwezig of Afwezig!',
    url: './',
  };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    if (event.data) payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './assets/apple-touch-icon.png',
      badge: './assets/apple-touch-icon.png',
      data: { url: payload.url || './' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
