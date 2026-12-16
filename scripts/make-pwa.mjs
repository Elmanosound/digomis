// Génère ce qui rend chaque appli installable sur l'écran d'accueil d'un téléphone,
// dans Digomis_*/client/public : icônes, manifeste, page « injoignable », service worker.
//
//   node scripts/make-pwa.mjs        (après un `npm install` dans Digomis_cloud, pour sharp)
//
// À relancer après un changement de favicon.svg ou des textes ci-dessous ;
// les fichiers produits sont versionnés.
import fs from 'fs/promises';
import path from 'path';
import { createHash } from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(path.join(root, 'Digomis_cloud/server/package.json'))('sharp');

const dark = { background: '#09090b', text: '#fafafa', muted: '#a1a1aa' };
const light = { background: '#f9fafb', text: '#111827', muted: '#4b5563' };
const apps = [
  { dir: 'Digomis_auth', name: 'Digomis', short: 'Digomis', description: 'Portail des applis de la maison', ...dark, push: true },
  { dir: 'Digomis_videoclub', name: 'Digomis Videoclub', short: 'Videoclub', description: 'Films et séries de la maison', ...dark },
  { dir: 'Digomis_music_station', name: 'Digomis Music Station', short: 'Music', description: 'La musique de la maison', ...dark, worker: musicWorker },
  { dir: 'Digomis_cloud', name: 'Digomis Cloud', short: 'Cloud', description: 'Fichiers personnels et partagés', ...dark },
  { dir: 'Digomis_family', name: 'Digomis Family', short: 'Family', description: 'Agenda, listes et messages de la famille', ...light },
];

const offlinePage = (app, icon) => `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="${app.background}" />
    <title>${app.name}</title>
    <style>
      body { margin: 0; min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center;
        box-sizing: border-box; padding: 2rem; text-align: center; font: 1rem/1.5 system-ui, sans-serif; background: ${app.background}; color: ${app.text}; }
      svg { width: 72px; height: 72px; }
      h1 { font-size: 1.25rem; margin: 1.5rem 0 0.5rem; }
      p { margin: 0; max-width: 22rem; color: ${app.muted}; }
      button { margin-top: 1.5rem; border: 0; border-radius: 0.75rem; padding: 0.75rem 1.5rem; font: inherit; font-weight: 600; background: ${app.text}; color: ${app.background}; }
    </style>
  </head>
  <body>
    ${icon.trim()}
    <h1>${app.short} est injoignable</h1>
    <p>Vérifiez votre connexion. Hors de la maison, Tailscale doit être activé sur cet appareil.</p>
    <button type="button" onclick="location.reload()">Réessayer</button>
    <script>addEventListener('online', () => location.reload());</script>
  </body>
</html>
`;

// À part Music, volontairement minimal : rien n'est gardé en cache à part la page « injoignable »,
// donc une mise à jour de Digomis est visible tout de suite.
const serviceWorker = (version) => `// Généré par scripts/make-pwa.mjs.
const CACHE = 'digomis-offline-${version}';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request('/offline.html', { cache: 'reload' }))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('digomis-offline-') && k !== CACHE).map((k) => caches.delete(k)))));
});

// Seules les ouvertures de page sont concernées : ni l'API, ni les téléchargements, ni les flux.
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate' || /^\\/(api|uploads)\\//.test(new URL(e.request.url).pathname)) return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match('/offline.html')) ?? Response.error()));
});
`;

/**
 * Music s'ouvre aussi sans réseau, pour écouter les titres téléchargés : l'appli
 * elle-même est gardée en cache, mais la version du serveur passe toujours avant.
 */
function musicWorker(version) {
  return `// Généré par scripts/make-pwa.mjs.
const CACHE = 'digomis-offline-${version}';
const SHELL = 'digomis-music-shell';
// Titres téléchargés et leurs pochettes : rempli par l'appli (client/src/lib/offline.ts).
const FILES = 'digomis-music-files';

/** Garde la page d'accueil et les fichiers dont elle a besoin. */
async function saveShell(res) {
  const html = await res.text();
  const shell = await caches.open(SHELL);
  const saved = await shell.match('/');
  if (saved && (await saved.text()) === html) return;
  const assets = [...html.matchAll(/(?:src|href)="(\\/assets\\/[^"]+)"/g)].map((m) => m[1]);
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
`;
}

// Portail : reçoit les notifications de toutes les applis (Digomis_auth/server/src/services/push.ts).
const pushHandlers = `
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
`;

for (const app of apps) {
  const out = path.join(root, app.dir, 'client/public');
  const svg = await fs.readFile(path.join(out, 'favicon.svg'), 'utf8');
  // iOS et Android découpent eux-mêmes l'icône : il leur faut un carré plein, sans coins arrondis.
  const square = svg.replace(/(<rect [^>]*?) rx="\d+"/, '$1');
  if (square === svg) throw new Error(`${app.dir} : fond arrondi introuvable dans favicon.svg`);
  const png = (source, size, name) =>
    sharp(Buffer.from(source), { density: 1200 }).resize(size, size).png({ compressionLevel: 9 }).toFile(path.join(out, name));
  await png(svg, 192, 'icon-192.png');
  await png(svg, 512, 'icon-512.png');
  await png(square, 512, 'icon-maskable-512.png');
  await png(square, 180, 'apple-touch-icon.png');

  const manifest = {
    id: '/',
    name: app.name,
    short_name: app.short,
    description: app.description,
    lang: 'fr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: app.background,
    theme_color: app.background,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  await fs.writeFile(path.join(out, 'manifest.webmanifest'), `${JSON.stringify(manifest, null, 2)}\n`);
  const offline = offlinePage(app, svg);
  await fs.writeFile(path.join(out, 'offline.html'), offline);
  await fs.writeFile(path.join(out, 'sw.js'), (app.worker ?? serviceWorker)(createHash('sha256').update(offline).digest('hex').slice(0, 8)) + (app.push ? pushHandlers : ''));
  console.log(`${app.dir} : prêt`);
}
