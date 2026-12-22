/**
 * DuvalWaters Offline Service Worker (v1.8.0)
 * Precaches the app shell, self-hosted Leaflet 1.9.4 assets, PWA icons, offline
 * catch log & habitat/glossary modules, and 2026 FWC Fish Guide, Florida Permits,
 * NEFL Habitat-to-Bait Matrix & Beginner Glossary JSON for zero-signal creeks.
 */
const CACHE_NAME = 'duvalwaters-offline-v1.8';

const OFFLINE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/styles.css',
  '/js/app.js',
  '/js/catch_log.js',
  '/js/habitat_engine.js',
  '/vendor/leaflet/leaflet.css',
  '/vendor/leaflet/leaflet.js',
  '/vendor/leaflet/images/marker-icon.png',
  '/vendor/leaflet/images/marker-icon-2x.png',
  '/vendor/leaflet/images/marker-shadow.png',
  '/vendor/leaflet/images/layers.png',
  '/vendor/leaflet/images/layers-2x.png',
  '/assets/brand/duvalwaters-logo.jpg',
  '/assets/brand/duvalwaters-icon-192.png',
  '/assets/brand/duvalwaters-icon-512.png',
  '/api/bootstrap',
  '/api/fish-guide',
  '/api/permits',
  '/data/fish_guide_2026.json',
  '/data/permits_2026.json',
  '/data/nefl_habitat_bait_matrix_v1.json',
  '/data/nefl_angler_boating_glossary_v1.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(
        OFFLINE_ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept or cache health probes (/health, /healthz, /api/health)
  if (
    url.pathname === '/health' ||
    url.pathname === '/healthz' ||
    url.pathname === '/api/health'
  ) {
    return;
  }

  // Cache-first with background revalidation for offline-critical 2026 guides, habitat matrix & glossary
  const isOfflineCritical =
    url.pathname === '/data/fish_guide_2026.json' ||
    url.pathname === '/data/permits_2026.json' ||
    url.pathname === '/data/nefl_habitat_bait_matrix_v1.json' ||
    url.pathname === '/data/nefl_angler_boating_glossary_v1.json' ||
    url.pathname === '/api/fish-guide' ||
    url.pathname === '/api/permits';

  if (isOfflineCritical) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        return (await networkPromise) || new Response('[]', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      })
    );
    return;
  }

  // Network-first with cache fallback for HTML, JS, CSS, vendor assets, and live APIs
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return (await caches.match('/')) || (await caches.match('/index.html'));
        }
        return new Response(JSON.stringify({ offline: true, error: 'Offline — cached data unavailable for this feed.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      })
  );
});
