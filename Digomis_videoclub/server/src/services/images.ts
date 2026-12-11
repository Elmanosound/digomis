// Cache disque des images TMDB : chaque affiche n'est téléchargée qu'une fois,
// puis servie par le NAS (rapide, et utilisable même hors ligne).
import fs from 'fs/promises';
import { createWriteStream } from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { env } from '../config/env.js';

export const IMAGE_SIZES = new Set(['w92', 'w185', 'w300', 'w342', 'w500', 'w780', 'w1280', 'original']);
const FILE_RE = /^[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/;

export function isValidImage(size: string, file: string): boolean {
  return IMAGE_SIZES.has(size) && FILE_RE.test(file);
}

const inflight = new Map<string, Promise<string>>();

/** Chemin local de l'image, téléchargée au besoin depuis image.tmdb.org. */
export async function getCachedImage(size: string, file: string): Promise<string> {
  const target = path.join(env.DATA_DIR, 'images', size, file);
  try {
    await fs.access(target);
    return target;
  } catch {
    /* pas encore en cache */
  }

  const key = `${size}/${file}`;
  let job = inflight.get(key);
  if (!job) {
    job = (async () => {
      const res = await fetch(`https://image.tmdb.org/t/p/${size}/${file}`, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok || !res.body) throw new Error(`Image TMDB ${key} → HTTP ${res.status}`);
      await fs.mkdir(path.dirname(target), { recursive: true });
      const tmp = `${target}.part`;
      await pipeline(Readable.fromWeb(res.body as never), createWriteStream(tmp));
      await fs.rename(tmp, target);
      return target;
    })().finally(() => inflight.delete(key));
    inflight.set(key, job);
  }
  return job;
}
