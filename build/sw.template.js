/* CronoBoard service worker. Generated at build time from build/sw.template.js. */
const VERSION = '__VERSION__';
const PRECACHE = ['__PRECACHE__'];
const SHELL = `cronoboard-shell-${VERSION}`;
const RUNTIME = 'cronoboard-runtime-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('cronoboard-') && k !== SHELL && k !== RUNTIME).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate-update') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // The whole app is one document, so every navigation resolves to the cached shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(SHELL).then(async (cache) => (await cache.match('./', { ignoreVary: true })) ?? fetch(request)),
    );
    return;
  }

  event.respondWith(
    (async () => {
      // The host may add `Vary: Origin`, which would make identical files look different.
      const cached = await caches.match(request, { ignoreSearch: true, ignoreVary: true });
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && url.pathname.includes('/pdfjs/')) {
        const copy = response.clone();
        event.waitUntil(caches.open(RUNTIME).then((cache) => cache.put(request, copy)));
      }
      return response;
    })(),
  );
});
