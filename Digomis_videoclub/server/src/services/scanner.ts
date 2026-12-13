// Indexation des dossiers du NAS : on parcourt les fichiers vidéo, on crée /
// supprime les entrées correspondantes, puis on récupère les fiches TMDB.

import fs from 'fs/promises';
import path from 'path';
import type { ScanStatus } from '@digomis-videoclub/shared';
import { prisma } from '../config/db.js';
import { tmdbEnabled } from '../config/env.js';
import { logger } from '../config/logger.js';
import { isVideoFile, parseEpisode, parseMovie, parseTitle, sortTitle } from '../utils/parse.js';
import { isGone, walk, type FoundFile, type WalkResult } from '../utils/walk.js';
import { ScanQueue, ScanStopped } from './scan-queue.js';
import { matchMovie, matchSeries, refreshEpisodes } from './metadata.js';
import type { Library } from '../generated/prisma/client.js';

const status: ScanStatus = {
  running: false,
  phase: 'idle',
  folders: 0,
  found: 0,
  currentPath: null,
  waiting: 0,
  stopping: false,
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

export const getScanStatus = (): ScanStatus => ({
  ...status,
  errors: [...status.errors],
  waiting: queue.waiting,
  stopping: queue.isStopping,
});

const SAMPLE = /(^|[\s._-])sample([\s._-]|$)/i;
/** Les « samples » de quelques Mo n'ont rien à faire dans la médiathèque. */
const isSample = (f: FoundFile) =>
  SAMPLE.test(path.basename(f.path, path.extname(f.path))) && f.size < 300n * 1024n * 1024n;

const MAX_ERRORS = 300;
/** Visible dans l'appli (page Bibliothèques) ET dans le journal du service. */
function addError(message: string) {
  logger.warn(message);
  if (status.errors.length < MAX_ERRORS) status.errors.push(message);
}

/** Cherche les fichiers d'une bibliothèque en tenant le statut à jour. */
async function findFiles(lib: Library, accept: (name: string) => boolean) {
  Object.assign(status, { phase: 'search', folders: 0, found: 0, processed: 0, total: 0 });
  const result = await walk(lib.path, {
    accept,
    onFolder: (dir, found) => {
      queue.check(lib.id);
      Object.assign(status, { currentPath: dir, folders: status.folders + 1, found });
    },
  });
  queue.check(lib.id);
  for (const u of result.unreadable) addError(`Lecture impossible : ${u.path} (${u.reason})`);
  logger.info({ library: lib.name, folders: status.folders, files: result.files.length }, 'Recherche des fichiers terminée');
  Object.assign(status, { phase: 'files', currentPath: null, total: result.files.length });
  return result;
}

async function scanMovies(lib: Library, files: FoundFile[], unreadable: WalkResult['unreadable']) {
  const existing = await prisma.movie.findMany({ where: { libraryId: lib.id }, select: { id: true, filePath: true, fileSize: true } });
  const known = new Map(existing.map((m) => [m.filePath, m]));
  const onDisk = new Set(files.map((f) => f.path));

  status.total = files.length;
  for (const file of files) {
    queue.check(lib.id);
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

  const gone = existing.filter((m) => isGone(m.filePath, onDisk, unreadable)).map((m) => m.id);
  if (gone.length) {
    await prisma.movie.deleteMany({ where: { id: { in: gone } } });
    status.removed += gone.length;
  }
}

async function scanSeries(lib: Library, files: FoundFile[], unreadable: WalkResult['unreadable']) {
  const existing = await prisma.episode.findMany({
    where: { series: { libraryId: lib.id } },
    select: { id: true, filePath: true, fileSize: true },
  });
  const known = new Map(existing.map((e) => [e.filePath, e]));
  const onDisk = new Set(files.map((f) => f.path));
  const seriesCache = new Map<string, string>();

  status.total = files.length;
  for (const file of files) {
    queue.check(lib.id);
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
      addError(`Saison/épisode introuvable dans le nom : ${path.relative(lib.path, file.path)}`);
      continue;
    }

    // Série = premier dossier sous la bibliothèque ("Séries/Dark/Saison 1/…"),
    // ou, pour un fichier posé à la racine, le nom lu avant SxxEyy.
    const parts = path.relative(lib.path, file.path).split(path.sep);
    const folderKey = parts.length > 1 ? parts[0] : ep.showName ? `~${ep.showName}` : null;
    if (!folderKey) {
      addError(`Série inconnue pour : ${parts.join('/')}`);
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

  const gone = existing.filter((e) => isGone(e.filePath, onDisk, unreadable)).map((e) => e.id);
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
      queue.check(lib.id);
      await matchMovie(m.id);
      status.processed++;
    }
  } else {
    const series = await prisma.series.findMany({ where: { libraryId: lib.id, ...pending }, select: { id: true, tmdbId: true } });
    status.total = series.length;
    for (const s of series) {
      queue.check(lib.id);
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
  for (const s of series) {
    queue.check(lib.id);
    await refreshEpisodes(s.id, s.tmdbId!);
  }
}

async function scanOne(lib: Library, retryUnmatched: boolean) {
  Object.assign(status, { phase: 'search', libraryId: lib.id, libraryName: lib.name, processed: 0, total: 0 });
  logger.info({ library: lib.name, path: lib.path }, 'Scan de la bibliothèque');

  try {
    await fs.access(lib.path);
  } catch {
    addError(`Dossier inaccessible : ${lib.path} (disque débranché ?)`);
    // On ne supprime rien si le dossier a disparu : c'est souvent temporaire.
    return;
  }

  const { files: found, unreadable } = await findFiles(lib, isVideoFile);
  const files = found.filter((f) => !isSample(f));
  if (lib.type === 'movies') await scanMovies(lib, files, unreadable);
  else await scanSeries(lib, files, unreadable);

  await fetchMetadata(lib, retryUnmatched);
  await fillNewEpisodes(lib);
  await prisma.library.update({ where: { id: lib.id }, data: { lastScanAt: new Date() } });
}

interface ScanJob {
  libraryId?: string;
  retryUnmatched?: boolean;
}

async function runJob(job: ScanJob) {
  try {
    const libs = await prisma.library.findMany({ where: job.libraryId ? { id: job.libraryId } : {} });
    for (const lib of libs) {
      try {
        await scanOne(lib, job.retryUnmatched ?? false);
      } catch (err) {
        if (!(err instanceof ScanStopped)) throw err;
        logger.info({ library: lib.name }, 'Scan arrêté à la demande');
        if (queue.isStopping) break;
      }
    }
  } catch (err) {
    logger.error({ err }, 'Scan interrompu');
    addError(`Scan interrompu : ${(err as Error).message}`);
  }
}

// Trace régulière dans le journal : un scan long ou bloqué s'y repère tout de suite.
let progressTimer: ReturnType<typeof setInterval> | undefined;

const queue: ScanQueue<ScanJob> = new ScanQueue<ScanJob>(runJob, {
  onStart: () => {
    Object.assign(status, { running: true, added: 0, removed: 0, errors: [], startedAt: new Date().toISOString(), finishedAt: null });
    progressTimer = setInterval(() => {
      const { libraryName, phase, folders, found, currentPath, processed, total } = status;
      logger.info({ library: libraryName, phase, folders, found, currentPath, processed, total }, 'Scan en cours');
    }, 30_000);
  },
  onEnd: () => {
    clearInterval(progressTimer);
    Object.assign(status, { running: false, phase: 'idle', libraryId: null, libraryName: null, currentPath: null, finishedAt: new Date().toISOString() });
    logger.info({ added: status.added, removed: status.removed, errors: status.errors.length }, 'Scan terminé');
  },
});

/** Lance un scan en arrière-plan, ou le met en attente ; false s'il est déjà en cours ou prévu. */
export const startScan = (job: ScanJob = {}): boolean => queue.add(job);
export const stopScan = (): void => queue.stop();
/** À appeler quand une bibliothèque est supprimée : arrête son scan s'il tourne. */
export const forgetLibrary = (libraryId: string): void => queue.removeLibrary(libraryId);
