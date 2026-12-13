// Généré par scripts/make-pwa.mjs.
const CACHE = 'digomis-offline-c4ef5f7a';
const SHELL = 'digomis-music-shell';
// Titres téléchargés et leurs pochettes : rempli par l'appli (client/src/lib/offline.ts).
const FILES = 'digomis-music-files';

/** Garde la page d'accueil et les fichiers dont elle a besoin. */
async function saveShell(res) {
  const html = await res.text();
  const shell = await caches.open(SHELL);
  const saved = await shell.match('/');
  if (saved && (await saved.text()) === html) return;
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  await shell.addAll(assets);
  await shell.put('/', new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  for (const req of await shell.keys()) {
    const { pathname } = new URL(req.url);
    if (pathname !== '/' && !assets.includes(pathname)) await shell.delete(req);
  }
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    Promise.all([
      caches.open(CACHE).then((c) => c.add(new Request('/offline.html', { cache: 'reload' }))),
      fetch('/', { cache: 'reload' }).then((res) => (res.ok ? saveShell(res) : undefined)),
    ]),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('digomis-offline-') && k !== CACHE).map((k) => caches.delete(k)))));
});

async function openPage(e) {
  const saved = await caches.match('/', { cacheName: SHELL });
  try {
    // Sans Tailscale, la connexion peut rester en suspens : on n'attend pas plus de 4 s.
    const res = await fetch(e.request, saved ? { signal: AbortSignal.timeout(4000) } : undefined);
    if (res.ok) e.waitUntil(saveShell(res.clone()).catch(() => {}));
    if (res.status < 500) return res;
  } catch {}
  return saved ?? (await caches.match('/offline.html')) ?? Response.error();
}

/** Pochette d'un titre téléchargé : affichée tout de suite, et mise à jour derrière. */
async function cover(e, path) {
  const files = await caches.open(FILES);
  const saved = await files.match(path);
  if (!saved) return fetch(e.request);
  const fresh = fetch(e.request).then((res) => (res.ok ? files.put(path, res) : undefined)).catch(() => {});
  if (new URL(e.request.url).search) {
    // Pochette qui vient d'être changée : l'ancienne ne convient plus.
    await fresh;
    return (await files.match(path)) ?? saved;
  }
  e.waitUntil(fresh);
  return saved;
}

// Le reste de l'API et les flux audio ne passent pas par ici.
self.addEventListener('fetch', (e) => {
  const { origin, pathname } = new URL(e.request.url);
  if (e.request.method !== 'GET' || origin !== location.origin) return;
  if (pathname.startsWith('/api/v1/covers/')) e.respondWith(cover(e, pathname));
  else if (pathname.startsWith('/assets/')) e.respondWith(caches.match(pathname, { cacheName: SHELL }).then((res) => res ?? fetch(e.request)));
  else if (e.request.mode === 'navigate' && !pathname.startsWith('/api/')) e.respondWith(openPage(e));
});
