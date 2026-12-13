// Pochettes d'albums : image intégrée au fichier audio, sinon cover.jpg /
// folder.jpg… dans le dossier de l'album. Copiée dans DATA_DIR/covers.
import fs from 'fs/promises';
import path from 'path';
import type { IPicture } from 'music-metadata';
import { env } from '../config/env.js';

const COVER_NAMES = ['cover', 'folder', 'front', 'album', 'albumart', 'albumartsmall', 'pochette'];
const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

export const coversDir = () => path.join(env.DATA_DIR, 'covers');

function extFromMime(mime: string): string {
  if (mime.includes('png')) return '.png';
  if (mime.includes('webp')) return '.webp';
  return '.jpg';
}

/** Cherche une image de pochette dans le dossier du morceau. */
export async function findFolderCover(dir: string): Promise<string | null> {
  let entries: string[];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return null;
  }
  const images = entries.filter((f) => IMAGE_EXT.includes(path.extname(f).toLowerCase()));
  for (const name of COVER_NAMES) {
    const hit = images.find((f) => path.basename(f, path.extname(f)).toLowerCase() === name);
    if (hit) return path.join(dir, hit);
  }
  // Une seule image dans le dossier : c'est très probablement la pochette.
  return images.length === 1 ? path.join(dir, images[0]) : null;
}

/**
 * Enregistre la pochette d'un album (image intégrée ou fichier du dossier).
 * Renvoie le nom du fichier en cache, ou null.
 */
export async function saveCover(albumId: string, picture: IPicture | undefined, folder: string): Promise<string | null> {
  await fs.mkdir(coversDir(), { recursive: true });
  if (picture?.data?.length) {
    const file = `${albumId}${extFromMime(picture.format)}`;
    await fs.writeFile(path.join(coversDir(), file), picture.data);
    return file;
  }
  const folderCover = await findFolderCover(folder);
  if (folderCover) {
    const file = `${albumId}${path.extname(folderCover).toLowerCase().replace('.jpeg', '.jpg')}`;
    await fs.copyFile(folderCover, path.join(coversDir(), file));
    return file;
  }
  return null;
}

/** Image envoyée à la main ; null si ce n'est ni un JPEG, ni un PNG, ni un WebP. */
export async function saveUploadedCover(albumId: string, data: Buffer): Promise<string | null> {
  const ext = data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? '.jpg'
    : data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? '.png'
      : data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP' ? '.webp'
        : null;
  if (!ext) return null;
  await fs.mkdir(coversDir(), { recursive: true });
  // Nouveau nom à chaque envoi : l'ancienne image reste lisible jusqu'à la mise à jour de la base.
  const file = `${albumId}-${Date.now().toString(36)}${ext}`;
  await fs.writeFile(path.join(coversDir(), file), data);
  return file;
}

export async function removeCover(file: string | null) {
  if (file) await fs.rm(path.join(coversDir(), file), { force: true });
}
