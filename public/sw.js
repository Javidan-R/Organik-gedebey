// Cache only versioned assets. HTML, API and user data stay on the network.
const CACHE_VERSION = 'v5';
const STATIC_CACHE = `yaylaq-static-${CACHE_VERSION}`;
const IMAGE_CACHE = `yaylaq-images-${CACHE_VERSION}`;
const CURRENT_CACHES = new Set([STATIC_CACHE, IMAGE_CACHE]);
const MAX_IMAGES = 100;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => (name.startsWith('organik-') || name.startsWith('yaylaq-static-') || name.startsWith('yaylaq-images-')) && !CURRENT_CACHES.has(name))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function storeResponse(cache, request, response, limit) {
  if (!response.ok || response.type === 'opaque' || /no-store|private/.test(response.headers.get('cache-control') || '')) return;
  await cache.put(request, response.clone());
  if (limit) {
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      request.mode === 'navigate' || url.pathname.startsWith('/api/') ||
      request.headers.has('RSC') || request.headers.has('Next-Router-Prefetch')) return;

  if (url.pathname.startsWith('/_next/static/')) {
    if (url.pathname.includes('/_app-pages-browser_') || url.pathname.includes('.hot-update.')) return;
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (/\bimmutable\b/i.test(response.headers.get('cache-control') || '')) {
        event.waitUntil(storeResponse(cache, request, response).catch(() => undefined));
      }
      return response;
    })());
  } else if (request.destination === 'image') {
    // Start the update within the event lifetime, including on a cache hit.
    const update = (async () => {
      const cache = await caches.open(IMAGE_CACHE);
      const response = await fetch(request);
      await storeResponse(cache, request, response, MAX_IMAGES).catch(() => undefined);
      return response;
    })();
    event.waitUntil(update.catch(() => undefined));
    event.respondWith((async () => {
      const cached = await caches.match(request, { cacheName: IMAGE_CACHE });
      return cached || update;
    })());
  }
});

// Background sync - offline actions
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-cart') {
    event.waitUntil(syncCartData());
  }
});

async function syncCartData() {
  // Cart sinxronizasiyası üçün logic
  try {
    const clients = await self.clients.matchAll();
    clients.forEach(client => {
      client.postMessage({ type: 'SYNC_COMPLETE' });
    });
  } catch (error) {
    console.error('Sync failed:', error);
  }
}

// Push notifications
self.addEventListener('push', (event) => {
  const options = {
    body: event.data?.text() || 'Yeni bildirişiniz var!',
    icon: '/yaylaq-mark.jpg',
    badge: '/yaylaq-mark.jpg',
    vibrate: [200, 100, 200],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    }
  };

  event.waitUntil(
    self.registration.showNotification('Yaylaq', options)
  );
});