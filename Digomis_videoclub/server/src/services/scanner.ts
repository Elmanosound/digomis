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
import { isExcluded, loadExcluded } from './exclusions.js';
import { announce, isRecent } from './notify.js';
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
    skip: (dir) => isExcluded(lib.id, dir),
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

type NewFile = Pick<FoundFile, 'path' | 'size'>;
type Known = { table: 'movie' | 'episode' | 'unsorted' | 'ignored'; id: string; libraryId: string; fileSize: bigint; seriesId: string | null };

/** Tous les fichiers déjà vus, quel que soit leur classement (y compris retirés). */
async function knownFiles() {
  const known = new Map<string, Known>();
  const select = { id: true, libraryId: true, filePath: true, fileSize: true };
  // Lus au même instant : un fichier qui change de classement pendant la lecture n'échappe pas au relevé.
  const [ignored, movies, unsorted, episodes] = await prisma.$transaction(
    [
      prisma.ignoredFile.findMany({ select }),
      prisma.movie.findMany({ select }),
      prisma.unsortedFile.findMany({ select }),
      prisma.episode.findMany({ select: { ...select, seriesId: true } }),
    ],
    { isolationLevel: 'RepeatableRead' },
  );
  for (const i of ignored) known.set(i.filePath, { table: 'ignored', seriesId: null, ...i });
  for (const m of movies) known.set(m.filePath, { table: 'movie', seriesId: null, ...m });
  for (const u of unsorted) known.set(u.filePath, { table: 'unsorted', seriesId: null, ...u });
  for (const e of episodes) known.set(e.filePath, { table: 'episode', ...e });
  return known;
}

/** La série commune à tous les fichiers connus d'un groupe, ou null s'ils sont partagés. */
class SeriesByGroup {
  private groups = new Map<string, string | null>();
  add(key: string, seriesId: string | null) {
    this.groups.set(key, this.groups.has(key) && this.groups.get(key) !== seriesId ? null : seriesId);
  }
  get(key: string) {
    return this.groups.get(key) ?? null;
  }
}

/** Classe les nouveaux fichiers d'une bibliothèque : film, épisode, ou à classer à la main. */
function fileAdder(lib: Library, known: Map<string, Known>) {
  // Premier dossier sous la bibliothèque : "Séries/Dark/Saison 1/…" → « Dark »
  const topFolder = (file: string) => {
    const parts = path.relative(lib.path, file).split(path.sep);
    return parts.length > 1 ? parts[0] : null;
  };
  // Un fichier ajouté à côté de fichiers reclassés suit le même classement.
  const byTopFolder = new SeriesByGroup();
  const byFolder = new SeriesByGroup();
  for (const [file, k] of known) {
    if (k.libraryId !== lib.id || k.table === 'ignored') continue;
    const top = topFolder(file);
    if (top && k.table === 'episode') byTopFolder.add(top, k.seriesId);
    byFolder.add(path.dirname(file), k.seriesId);
  }

  const addMovie = async (file: NewFile) => {
    const { title, year } = parseMovie(file.path);
    await prisma.movie.create({
      data: { libraryId: lib.id, filePath: file.path, fileSize: file.size, title, year, sortTitle: sortTitle(title), genres: [] },
    });
  };
  const addEpisode = (file: NewFile, seriesId: string, ep: { season: number; episode: number }) =>
    prisma.episode.create({
      data: { seriesId, libraryId: lib.id, filePath: file.path, fileSize: file.size, seasonNumber: ep.season, episodeNumber: ep.episode },
    });
  const existingSeries = async (id: string | null) =>
    id && (await prisma.series.findUnique({ where: { id }, select: { id: true } })) ? id : null;

  return async (file: NewFile): Promise<'movie' | 'episode' | 'unsorted'> => {
    const ep = parseEpisode(file.path);
    if (lib.type === 'movies') {
      const dir = path.dirname(file.path);
      const sibling = ep && dir !== lib.path ? await existingSeries(byFolder.get(dir)) : null;
      if (ep && sibling) {
        await addEpisode(file, sibling, ep);
        return 'episode';
      }
      await addMovie(file);
      return 'movie';
    }

    // Bibliothèque de séries : premier dossier, ou, pour un fichier posé à la
    // racine, le nom lu avant SxxEyy.
    const top = topFolder(file.path);
    const folderKey = top ?? (ep?.showName ? `~${ep.showName}` : null);
    if (!ep || !folderKey) {
      await prisma.unsortedFile.create({ data: { libraryId: lib.id, filePath: file.path, fileSize: file.size } });
      return 'unsorted';
    }
    let seriesId = top ? await existingSeries(byTopFolder.get(top)) : null;
    if (!seriesId) {
      const { title, year } = parseTitle(folderKey.replace(/^~/, ''));
      const series = await prisma.series.upsert({
        where: { libraryId_folderKey: { libraryId: lib.id, folderKey } },
        update: {},
        create: { libraryId: lib.id, folderKey, title, year, sortTitle: sortTitle(title), genres: [] },
      });
      seriesId = series.id;
    }
    await addEpisode(file, seriesId, ep);
    return 'episode';
  };
}

/** `fresh` reçoit les fichiers ajoutés au catalogue qui sont vraiment nouveaux. */
async function scanFiles(lib: Library, files: FoundFile[], unreadable: WalkResult['unreadable'], fresh: string[]) {
  const known = await knownFiles();
  // Un fichier retiré à la main reste noté même si son dossier est exclu depuis.
  const mine = [...known].filter(([file, k]) => k.libraryId === lib.id && !(k.table === 'ignored' && isExcluded(lib.id, file)));
  if (files.length === 0 && mine.some(([file]) => !isExcluded(lib.id, file))) {
    // Point de montage vide plutôt que bibliothèque vidée : tout oublier ferait
    // perdre le classement fait à la main et les positions de lecture.
    addError(`Aucune vidéo trouvée dans ${lib.path} : rien n'a été retiré (disque débranché ?)`);
    return;
  }

  const add = fileAdder(lib, known);
  status.total = files.length;
  for (const file of files) {
    queue.check(lib.id);
    status.processed++;
    if (isExcluded(lib.id, file.path)) continue; // dossier exclu pendant le scan
    const current = known.get(file.path);
    if (current) {
      if (current.fileSize !== file.size) {
        const args = { where: { id: current.id }, data: { fileSize: file.size } };
        if (current.table === 'movie') await prisma.movie.updateMany(args);
        else if (current.table === 'episode') await prisma.episode.updateMany(args);
        else if (current.table === 'unsorted') await prisma.unsortedFile.updateMany(args);
        else await prisma.ignoredFile.updateMany(args);
      }
      continue;
    }
    const added = await add(file);
    if (isExcluded(lib.id, file.path)) {
      // Exclu pendant l'ajout : le ménage de l'exclusion est peut-être déjà passé.
      const where = { filePath: file.path };
      await prisma.movie.deleteMany({ where });
      await prisma.episode.deleteMany({ where });
      await prisma.unsortedFile.deleteMany({ where });
      continue;
    }
    if (added === 'unsorted') {
      addError(`À classer à la main, série ou épisode introuvable dans le nom : ${path.relative(lib.path, file.path)}`);
    } else {
      status.added++;
      if (isRecent(file.mtime)) fresh.push(file.path);
    }
  }

  const onDisk = new Set(files.map((f) => f.path));
  const gone = mine.filter(([file]) => isGone(file, onDisk, unreadable)).map(([, k]) => k.id);
  if (gone.length) {
    const where = { id: { in: gone } };
    const movies = await prisma.movie.deleteMany({ where });
    const episodes = await prisma.episode.deleteMany({ where });
    await prisma.unsortedFile.deleteMany({ where });
    await prisma.ignoredFile.deleteMany({ where });
    status.removed += movies.count + episodes.count;
  }
  // Séries dont il ne reste plus aucun épisode.
  await prisma.series.deleteMany({ where: { episodes: { none: {} } } });
}

/** Remet au catalogue des fichiers retirés, classés comme lors d'un premier scan. */
export async function restoreFiles(ids: string[]) {
  const files = await prisma.ignoredFile.findMany({ where: { id: { in: ids } }, include: { library: true }, orderBy: { filePath: 'asc' } });
  const known = await knownFiles();
  const adders = new Map<string, ReturnType<typeof fileAdder>>();
  for (const f of files) {
    const add = adders.get(f.libraryId) ?? fileAdder(f.library, known);
    adders.set(f.libraryId, add);
    // Ajouté avant d'être oublié des fichiers retirés : un scan simultané le voit toujours comme connu.
    if (known.get(f.filePath)?.table === 'ignored') await add({ path: f.filePath, size: f.fileSize });
    await prisma.ignoredFile.deleteMany({ where: { id: f.id } });
  }
  void fetchRestored([...adders.keys()]);
}

/** Fiches TMDB des fichiers remis, en arrière-plan. */
async function fetchRestored(libraryIds: string[]) {
  if (!tmdbEnabled) return;
  try {
    const where = { libraryId: { in: libraryIds }, matched: false, metadataCheckedAt: null };
    for (const m of await prisma.movie.findMany({ where, select: { id: true } })) await matchMovie(m.id);
    for (const s of await prisma.series.findMany({ where, select: { id: true } })) await matchSeries(s.id);
    const partial = await prisma.series.findMany({
      where: { matched: true, tmdbId: { not: null }, episodes: { some: { title: null, libraryId: { in: libraryIds } } } },
      select: { id: true, tmdbId: true },
    });
    for (const s of partial) await refreshEpisodes(s.id, s.tmdbId!);
  } catch (err) {
    logger.warn({ err }, 'Fiches TMDB incomplètes pour les fichiers remis');
  }
}

async function fetchMetadata(lib: Library, retryUnmatched: boolean) {
  if (!tmdbEnabled) return;
  status.phase = 'metadata';
  status.processed = 0;

  const pending = retryUnmatched
    ? { matched: false }
    : { matched: false, metadataCheckedAt: null };

  const where = { libraryId: lib.id, ...pending };
  const movies = await prisma.movie.findMany({ where, select: { id: true } });
  const series = await prisma.series.findMany({ where, select: { id: true } });
  status.total = movies.length + series.length;
  for (const m of movies) {
    queue.check(lib.id);
    await matchMovie(m.id);
    status.processed++;
  }
  for (const s of series) {
    queue.check(lib.id);
    await matchSeries(s.id);
    status.processed++;
  }
}

/** Séries déjà identifiées : complète les épisodes ajoutés depuis. */
async function fillNewEpisodes(lib: Library) {
  if (!tmdbEnabled) return;
  const series = await prisma.series.findMany({
    where: { matched: true, tmdbId: { not: null }, episodes: { some: { title: null, libraryId: lib.id } } },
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

  await loadExcluded(lib.id);
  try {
    await fs.access(lib.path);
  } catch {
    addError(`Dossier inaccessible : ${lib.path} (disque débranché ?)`);
    // On ne supprime rien si le dossier a disparu : c'est souvent temporaire.
    return;
  }

  const { files: found, unreadable } = await findFiles(lib, isVideoFile);
  const files = found.filter((f) => !isSample(f));
  const fresh: string[] = [];
  try {
    await scanFiles(lib, files, unreadable, fresh);
    await fetchMetadata(lib, retryUnmatched);
    await fillNewEpisodes(lib);
    await prisma.library.update({ where: { id: lib.id }, data: { lastScanAt: new Date() } });
  } finally {
    // Après les fiches TMDB, pour avoir les vrais titres. Jamais au tout premier scan :
    // tout y est nouveau.
    if (lib.lastScanAt) await announce(fresh).catch((err) => logger.warn({ err }, 'Notifications du scan impossibles'));
  }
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
