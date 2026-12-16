const CACHE_NAME = 'fittrack-v3';
const MEDIA_CACHE = 'fittrack-hd-media-v1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './fittrack-icon.svg',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(APP_SHELL).catch(() => undefined);
        try {
          const manifestRes = await fetch('./precache-manifest.json', { cache: 'no-cache' });
          if (manifestRes.ok) {
            const files = await manifestRes.json();
            if (Array.isArray(files) && files.length > 0) {
              await cache.addAll(files);
            }
          }
        } catch {
          // ignore precache manifest fetch failure during local dev
        }
      })
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== MEDIA_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Cache-first offline persistence for 720p CC0 real-athlete MP4 loops
  if (
    url.origin === 'https://cdn.jsdelivr.net' &&
    url.pathname.includes('/workout-free-videos') &&
    url.pathname.endsWith('.mp4')
  ) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(url.href).then((cached) => {
          if (cached) return cached;
          return fetch(req.url, { mode: 'cors', credentials: 'omit' }).then((res) => {
            if (res && res.status === 200) {
              cache.put(url.href, res.clone()).catch(() => undefined);
            }
            return res;
          });
        })
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match('./index.html').then((cached) => cached || caches.match('./')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
