// Miniatures d'images et archives zip à la volée.
import fs from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Response } from 'express';
import { ZipArchive, type ArchiverError } from 'archiver';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

// sharp sait lire ces formats (pas le HEIC des iPhone sans libheif).
const THUMB_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.tif', '.tiff', '.bmp']);
export const canThumb = (name: string) => THUMB_EXT.has(path.extname(name).toLowerCase());

/** Miniature WebP (≈ 400 px), mise en cache selon le chemin, la taille et la date du fichier. */
export async function thumbnail(abs: string): Promise<string> {
  const st = await fs.stat(abs);
  const key = crypto.createHash('sha1').update(`${abs}|${st.size}|${st.mtimeMs}`).digest('hex');
  const out = path.join(env.CACHE_DIR, 'thumbs', key.slice(0, 2), `${key}.webp`);
  try {
    await fs.access(out);
    return out;
  } catch {
    /* à générer */
  }
  await fs.mkdir(path.dirname(out), { recursive: true });
  await sharp(abs, { failOn: 'none', animated: false })
    .rotate() // respecte l'orientation EXIF des photos
    .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 75 })
    .toFile(out);
  return out;
}

/** Envoie un zip (sans compression lourde : photos et vidéos sont déjà compressées). */
export async function sendZip(res: Response, filename: string, items: { abs: string; name: string; isDir: boolean }[]) {
  res.attachment(filename);
  res.type('application/zip');
  const archive = new ZipArchive({ zlib: { level: 1 } });
  archive.on('warning', (err: ArchiverError) => logger.warn({ err }, 'Zip : avertissement'));
  archive.on('error', (err: ArchiverError) => {
    logger.error({ err }, 'Zip : erreur');
    res.destroy(err);
  });
  res.on('close', () => {
    if (!res.writableFinished) archive.abort(); // téléchargement annulé
  });
  archive.pipe(res);
  for (const it of items) {
    if (it.isDir) archive.directory(it.abs, it.name);
    else archive.append(createReadStream(it.abs), { name: it.name });
  }
  await archive.finalize();
}
