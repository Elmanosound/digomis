// Indexation des dossiers du NAS : on parcourt les fichiers vidéo, on crée /
// supprime les entrées correspondantes, puis on récupère les fiches TMDB.

import fs from 'fs/promises';
import path from 'path';
import type { ScanStatus } from '@digomis-videoclub/shared';
import { prisma } from '../config/db.js';
import { tmdbEnabled } from '../config/env.js';
import { logger } from '../config/logger.js';
import { isVideoFile, parseEpisode, parseMovie, parseTitle, sortTitle } from '../utils/parse.js';
import { matchMovie, matchSeries, refreshEpisodes } from './metadata.js';
import type { Library } from '../generated/prisma/client.js';

interface FoundFile {
  path: string;
  size: bigint;
}

const status: ScanStatus = {
  running: false,
  phase: 'idle',
  libraryId: null,
  libraryName: null,
  processed: 0,
  total: 0,
  added: 0,
  removed: 0,
  errors: [],
  startedAt: null,
  finishedAt: null,
};

export const getScanStatus = (): ScanStatus => ({ ...status, errors: [...status.errors] });

const SKIP_DIRS = /^(\.|@eaDir$|#recycle$|\$RECYCLE\.BIN$|System Volume Information$|lost\+found$)/i;
const SAMPLE = /(^|[\s._-])sample([\s._-]|$)/i;

async function walk(dir: string, out: FoundFile[] = []): Promise<FoundFile[]> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    status.errors.push(`Lecture impossible : ${dir} (${(err as NodeJS.ErrnoException).code})`);
    return out;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.test(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(full, out);
    } else if (entry.isFile() && isVideoFile(entry.name)) {
      const stat = await fs.stat(full).catch(() => null);
      if (!stat) continue;
      // Les « samples » de quelques Mo n'ont rien à faire dans la médiathèque.
      if (SAMPLE.test(path.basename(entry.name, path.extname(entry.name))) && stat.size < 300 * 1024 * 1024) continue;
      out.push({ path: full, size: BigInt(stat.size) });
    }
  }
  return out;
}

async function scanMovies(lib: Library, files: FoundFile[]) {
  const existing = await prisma.movie.findMany({ where: { libraryId: lib.id }, select: { id: true, filePath: true, fileSize: true } });
  const known = new Map(existing.map((m) => [m.filePath, m]));
  const onDisk = new Set(files.map((f) => f.path));

  status.total = files.length;
  for (const file of files) {
    status.processed++;
    const current = known.get(file.path);
    if (current) {
      if (current.fileSize !== file.size) {
        await prisma.movie.update({ where: { id: current.id }, data: { fileSize: file.size } });
      }
      continue;
    }
    const { title, year } = parseMovie(file.path);
    await prisma.movie.create({
      data: { libraryId: lib.id, filePath: file.path, fileSize: file.size, title, year, sortTitle: sortTitle(title), genres: [] },
    });
    status.added++;
  }

  const gone = existing.filter((m) => !onDisk.has(m.filePath)).map((m) => m.id);
  if (gone.length) {
    await prisma.movie.deleteMany({ where: { id: { in: gone } } });
    status.removed += gone.length;
  }
}

async function scanSeries(lib: Library, files: FoundFile[]) {
  const existing = await prisma.episode.findMany({
    where: { series: { libraryId: lib.id } },
    select: { id: true, filePath: true, fileSize: true },
  });
  const known = new Map(existing.map((e) => [e.filePath, e]));
  const onDisk = new Set(files.map((f) => f.path));
  const seriesCache = new Map<string, string>();

  status.total = files.length;
  for (const file of files) {
    status.processed++;
    const current = known.get(file.path);
    if (current) {
      if (current.fileSize !== file.size) {
        await prisma.episode.update({ where: { id: current.id }, data: { fileSize: file.size } });
      }
      continue;
    }

    const ep = parseEpisode(file.path);
    if (!ep) {
      status.errors.push(`Saison/épisode introuvable dans le nom : ${path.relative(lib.path, file.path)}`);
      continue;
    }

    // Série = premier dossier sous la bibliothèque ("Séries/Dark/Saison 1/…"),
    // ou, pour un fichier posé à la racine, le nom lu avant SxxEyy.
    const parts = path.relative(lib.path, file.path).split(path.sep);
    const folderKey = parts.length > 1 ? parts[0] : ep.showName ? `~${ep.showName}` : null;
    if (!folderKey) {
      status.errors.push(`Série inconnue pour : ${parts.join('/')}`);
      continue;
    }

    let seriesId = seriesCache.get(folderKey);
    if (!seriesId) {
      const { title, year } = parseTitle(folderKey.replace(/^~/, ''));
      const series = await prisma.series.upsert({
        where: { libraryId_folderKey: { libraryId: lib.id, folderKey } },
        update: {},
        create: { libraryId: lib.id, folderKey, title, year, sortTitle: sortTitle(title), genres: [] },
      });
      seriesId = series.id;
      seriesCache.set(folderKey, seriesId);
    }

    await prisma.episode.create({
      data: {
        seriesId,
        filePath: file.path,
        fileSize: file.size,
        seasonNumber: ep.season,
        episodeNumber: ep.episode,
      },
    });
    status.added++;
  }

  const gone = existing.filter((e) => !onDisk.has(e.filePath)).map((e) => e.id);
  if (gone.length) {
    await prisma.episode.deleteMany({ where: { id: { in: gone } } });
    status.removed += gone.length;
  }
  // Séries dont il ne reste plus aucun épisode.
  await prisma.series.deleteMany({ where: { libraryId: lib.id, episodes: { none: {} } } });
}

async function fetchMetadata(lib: Library, retryUnmatched: boolean) {
  if (!tmdbEnabled) return;
  status.phase = 'metadata';
  status.processed = 0;

  const pending = retryUnmatched
    ? { matched: false }
    : { matched: false, metadataCheckedAt: null };

  if (lib.type === 'movies') {
    const movies = await prisma.movie.findMany({ where: { libraryId: lib.id, ...pending }, select: { id: true } });
    status.total = movies.length;
    for (const m of movies) {
      await matchMovie(m.id);
      status.processed++;
    }
  } else {
    const series = await prisma.series.findMany({ where: { libraryId: lib.id, ...pending }, select: { id: true, tmdbId: true } });
    status.total = series.length;
    for (const s of series) {
      await matchSeries(s.id);
      status.processed++;
    }
  }
}

/** Séries déjà identifiées : complète les épisodes ajoutés depuis. */
async function fillNewEpisodes(lib: Library) {
  if (!tmdbEnabled || lib.type !== 'series') return;
  const series = await prisma.series.findMany({
    where: { libraryId: lib.id, matched: true, tmdbId: { not: null }, episodes: { some: { title: null } } },
    select: { id: true, tmdbId: true },
  });
  for (const s of series) await refreshEpisodes(s.id, s.tmdbId!);
}

async function scanOne(lib: Library, retryUnmatched: boolean) {
  Object.assign(status, { phase: 'files', libraryId: lib.id, libraryName: lib.name, processed: 0, total: 0 });
  logger.info({ library: lib.name, path: lib.path }, 'Scan de la bibliothèque');

  try {
    await fs.access(lib.path);
  } catch {
    status.errors.push(`Dossier inaccessible : ${lib.path} (disque débranché ?)`);
    // On ne supprime rien si le dossier a disparu : c'est souvent temporaire.
    return;
  }

  const files = await walk(lib.path);
  if (lib.type === 'movies') await scanMovies(lib, files);
  else await scanSeries(lib, files);

  await fetchMetadata(lib, retryUnmatched);
  await fillNewEpisodes(lib);
  await prisma.library.update({ where: { id: lib.id }, data: { lastScanAt: new Date() } });
}

/**
 * Lance le scan (une ou toutes les bibliothèques) en arrière-plan.
 * Renvoie false si un scan est déjà en cours.
 */
export function startScan(opts: { libraryId?: string; retryUnmatched?: boolean } = {}): boolean {
  if (status.running) return false;
  Object.assign(status, {
    running: true,
    added: 0,
    removed: 0,
    errors: [],
    startedAt: new Date().toISOString(),
    finishedAt: null,
  });

  (async () => {
    try {
      const libs = await prisma.library.findMany({ where: opts.libraryId ? { id: opts.libraryId } : {} });
      for (const lib of libs) await scanOne(lib, opts.retryUnmatched ?? false);
    } catch (err) {
      logger.error({ err }, 'Scan interrompu');
      status.errors.push(`Scan interrompu : ${(err as Error).message}`);
    } finally {
      Object.assign(status, {
        running: false,
        phase: 'idle',
        libraryId: null,
        libraryName: null,
        finishedAt: new Date().toISOString(),
      });
      logger.info({ added: status.added, removed: status.removed, errors: status.errors.length }, 'Scan terminé');
    }
  })();
  return true;
}
