// Généré par scripts/make-pwa.mjs.
const CACHE = 'digomis-offline-f12c1710';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request('/offline.html', { cache: 'reload' }))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('digomis-offline-') && k !== CACHE).map((k) => caches.delete(k)))));
});

// Seules les ouvertures de page sont concernées : ni l'API, ni les téléchargements, ni les flux.
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate' || /^\/(api|uploads)\//.test(new URL(e.request.url).pathname)) return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match('/offline.html')) ?? Response.error()));
});
