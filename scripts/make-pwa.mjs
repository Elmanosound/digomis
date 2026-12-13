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
  { dir: 'Digomis_auth', name: 'Digomis', short: 'Digomis', description: 'Portail des applis de la maison', ...dark },
  { dir: 'Digomis_videoclub', name: 'Digomis Videoclub', short: 'Videoclub', description: 'Films et séries de la maison', ...dark },
  { dir: 'Digomis_music_station', name: 'Digomis Music Station', short: 'Music', description: 'La musique de la maison', ...dark },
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

// Volontairement minimal : rien n'est gardé en cache à part la page « injoignable »,
// donc une mise à jour de Digomis est visible tout de suite.
const serviceWorker = (version) => `// Généré par scripts/make-pwa.mjs.
const CACHE = 'digomis-offline-${version}';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request('/offline.html', { cache: 'reload' }))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});

// Seules les ouvertures de page sont concernées : ni l'API, ni les téléchargements, ni les flux.
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate' || /^\\/(api|uploads)\\//.test(new URL(e.request.url).pathname)) return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match('/offline.html')) ?? Response.error()));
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
  await fs.writeFile(path.join(out, 'sw.js'), serviceWorker(createHash('sha256').update(offline).digest('hex').slice(0, 8)));
  console.log(`${app.dir} : prêt`);
}
