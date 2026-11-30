const CACHE = 'safe-tx-lens-offline-v2';
const OFFLINE = '/web/offline.html';
const OFFLINE_STYLE = '/web/offline.css';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([OFFLINE, OFFLINE_STYLE])));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))),
    self.clients.claim(),
  ]));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // The saved page needs its stylesheet when the network is unreachable.
  if (url.pathname === OFFLINE_STYLE) return event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_STYLE)));
  if (event.request.mode !== 'navigate' || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
});
