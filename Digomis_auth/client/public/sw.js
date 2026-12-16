// Généré par scripts/make-pwa.mjs.
const CACHE = 'digomis-offline-1c2eb0cf';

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

self.addEventListener('push', (e) => {
  let n = {};
  try {
    n = e.data ? e.data.json() : {};
  } catch {}
  e.waitUntil(
    self.registration.showNotification(n.title || 'Digomis', {
      body: n.body || '',
      tag: n.tag,
      renotify: Boolean(n.tag),
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: n.url || '/' },
    }),
  );
});

// Toucher la notification : l'appli concernée, déjà ouverte si possible.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data && e.notification.data.url ? e.notification.data.url : '/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url === url && 'focus' in c);
      return open ? open.focus() : self.clients.openWindow(url);
    }),
  );
});
