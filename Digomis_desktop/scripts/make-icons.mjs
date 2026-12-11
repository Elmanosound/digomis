// Génère les icônes PNG (lanceur Linux, barre système) à partir de icons/icon.svg.
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = await fs.readFile(path.join(root, 'icons', 'icon.svg'));
const out = path.join(root, 'build', 'icons');
await fs.mkdir(out, { recursive: true });

// electron-builder attend des fichiers « 256x256.png » dans le dossier d'icônes Linux.
for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(path.join(out, `${size}x${size}.png`));
}
// Icône de la barre système (zone de notification) et de la fenêtre.
await sharp(svg, { density: 300 }).resize(22, 22).png().toFile(path.join(out, 'tray.png'));
await sharp(svg, { density: 300 }).resize(44, 44).png().toFile(path.join(out, 'tray@2x.png'));
await fs.copyFile(path.join(out, '512x512.png'), path.join(out, 'icon.png'));
console.log(`Icônes générées dans ${path.relative(root, out)}`);
