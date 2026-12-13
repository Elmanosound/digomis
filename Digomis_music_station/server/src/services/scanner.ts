// Indexation des dossiers de musique : lecture des tags de chaque fichier,
// création des artistes / albums / morceaux, extraction des pochettes.
import fs from 'fs/promises';
import path from 'path';
import { parseFile, type IAudioMetadata } from 'music-metadata';
import type { ScanStatus } from '@digomis-music/shared';
import { prisma } from '../config/db.js';
import { logger } from '../config/logger.js';
import {
  UNKNOWN_ALBUM,
  UNKNOWN_ARTIST,
  VARIOUS_ARTISTS,
  cleanGenre,
  cleanTag,
  parseTrackFileName,
  sortKey,
} from '../utils/text.js';
import { isGone, walk, type FoundFile } from '../utils/walk.js';
import { removeCover, saveCover } from './covers.js';
import { albumAfterRenames, catalogLock, loadRenames, type Renames, type TrackEdits } from './corrections.js';
import { ScanQueue, ScanStopped } from './scan-queue.js';
import { Prisma, type Library } from '../generated/prisma/client.js';

export const AUDIO_EXTENSIONS = new Set(['.mp3', '.flac', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.wav', '.wma', '.aiff', '.alac']);

const status: ScanStatus = {
  running: false,
  phase: 'idle',
  folders: 0,
  found: 0,
  currentPath: null,
  waiting: 0,
  stopping: false,
  libraryName: null,
  processed: 0,
  total: 0,
  added: 0,
  updated: 0,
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

// Caches pour éviter des milliers de requêtes identiques pendant un scan.
const artistCache = new Map<string, string>();
const albumCache = new Map<string, { id: string; hasCover: boolean }>();
let renames: Renames | null = null;
/** À appeler (sous catalogLock) après toute correction : un scan en cours repart de la base. */
export function forgetCatalogCache() {
  artistCache.clear();
  albumCache.clear();
  renames = null;
}

export async function artistId(name: string): Promise<string> {
  const cached = artistCache.get(name);
  if (cached) return cached;
  const a = await prisma.artist.upsert({ where: { name }, update: {}, create: { name, sortName: sortKey(name) } });
  artistCache.set(name, a.id);
  return a.id;
}

/** Déduit les champs d'un morceau à partir des tags (avec repli sur le nom de fichier et les dossiers). */
export function describeTrack(filePath: string, meta: IAudioMetadata | null) {
  const c = meta?.common;
  const stem = path.basename(filePath, path.extname(filePath));
  const fromName = parseTrackFileName(stem);
  const albumFolder = path.basename(path.dirname(filePath));
  const artistFolder = path.basename(path.dirname(path.dirname(filePath)));

  const artist = cleanTag(c?.artist) ?? cleanTag(c?.albumArtist) ?? UNKNOWN_ARTIST;
  // Compilations : l'album est rangé sous « Artistes variés ».
  const albumArtist =
    cleanTag(c?.albumArtist) ?? (c?.compilation ? VARIOUS_ARTISTS : null) ?? (c?.artist ? artist : null) ?? (artistFolder || UNKNOWN_ARTIST);

  return {
    title: cleanTag(c?.title) ?? fromName.title,
    artist,
    albumArtist,
    album: cleanTag(c?.album) ?? (albumFolder || UNKNOWN_ALBUM),
    trackNumber: c?.trackNumber ?? fromName.trackNumber,
    discNumber: c?.discNumber ?? null,
    year: c?.year ?? null,
    genre: cleanGenre(c?.genres),
    duration: meta?.format.duration ?? 0,
    bitrate: meta?.format.bitrate ? Math.round(meta.format.bitrate / 1000) : null,
    format: (meta?.format.container ?? path.extname(filePath).slice(1)).toUpperCase(),
    picture: c?.picture?.[0],
  };
}

async function indexFile(lib: Library, file: FoundFile, existingId: string | null, restored: TrackEdits | null = null) {
  let meta: IAudioMetadata | null = null;
  try {
    meta = await parseFile(file.path, { duration: false, skipCovers: false });
  } catch (err) {
    addError(`Tags illisibles : ${path.relative(lib.path, file.path)} (${(err as Error).message})`);
  }
  await catalogLock(() => saveTrack(lib, file, existingId, describeTrack(file.path, meta), restored));
}

async function saveTrack(lib: Library, file: FoundFile, existingId: string | null, tags: ReturnType<typeof describeTrack>, restored: TrackEdits | null) {
  const existing = existingId ? await prisma.track.findUnique({ where: { id: existingId }, select: { edits: true } }) : null;
  if (existingId && !existing) return; // retiré du catalogue pendant la lecture du fichier
  // Remis au catalogue entre-temps par une autre demande.
  if (!existingId && (await prisma.track.findUnique({ where: { filePath: file.path }, select: { id: true } }))) return;
  const edits = (existing?.edits as TrackEdits | null | undefined) ?? restored;
  renames ??= await loadRenames();
  const t = { ...tags, ...edits };
  t.artist = renames.artists.get(t.artist) ?? t.artist;
  [t.albumArtist, t.album] = albumAfterRenames(renames, t.albumArtist, t.album);

  const albumArtistId = await artistId(t.albumArtist);
  const trackArtistId = t.artist === t.albumArtist ? albumArtistId : await artistId(t.artist);

  const albumKey = `${albumArtistId}|${t.album}`;
  let album = albumCache.get(albumKey);
  if (!album) {
    const row = await prisma.album.upsert({
      where: { artistId_title: { artistId: albumArtistId, title: t.album } },
      update: {},
      create: { title: t.album, sortTitle: sortKey(t.album), artistId: albumArtistId, year: t.year, genre: t.genre },
    });
    album = { id: row.id, hasCover: Boolean(row.coverFile) };
    albumCache.set(albumKey, album);
  }
  if (!album.hasCover) {
    const cover = await saveCover(album.id, t.picture, path.dirname(file.path)).catch(() => null);
    if (cover) {
      await prisma.album.update({ where: { id: album.id }, data: { coverFile: cover } });
      album.hasCover = true;
    }
  }

  const data = {
    libraryId: lib.id,
    albumId: album.id,
    artistId: trackArtistId,
    title: t.title,
    trackNumber: t.trackNumber,
    discNumber: t.discNumber,
    duration: t.duration,
    genre: t.genre,
    year: t.year,
    format: t.format,
    bitrate: t.bitrate,
    fileSize: file.size,
    fileMtime: file.mtime,
  };
  if (existingId) {
    await prisma.track.update({ where: { id: existingId }, data });
  } else {
    await prisma.track.create({ data: { ...data, filePath: file.path, edits: edits ? { ...edits } : Prisma.DbNull } });
  }
}

/** Supprime albums puis artistes devenus vides (et leurs pochettes). À appeler sous catalogLock. */
export async function cleanupOrphans() {
  const emptyAlbums = await prisma.album.findMany({ where: { tracks: { none: {} } }, select: { id: true, coverFile: true } });
  for (const a of emptyAlbums) await removeCover(a.coverFile);
  await prisma.album.deleteMany({ where: { id: { in: emptyAlbums.map((a) => a.id) } } });
  await prisma.artist.deleteMany({ where: { albums: { none: {} }, tracks: { none: {} } } });
  forgetCatalogCache();
}

/** Remet au catalogue des fichiers retirés. Renvoie le nombre de fichiers introuvables (gardés dans la liste). */
export async function restoreFiles(ids: string[]): Promise<number> {
  const files = await prisma.ignoredFile.findMany({ where: { id: { in: ids } }, include: { library: true }, orderBy: { filePath: 'asc' } });
  let missing = 0;
  for (const f of files) {
    const st = await fs.stat(f.filePath).catch(() => null);
    if (!st) {
      missing++;
      continue;
    }
    await indexFile(f.library, { path: f.filePath, size: BigInt(st.size), mtime: st.mtime }, null, f.edits as TrackEdits | null);
    await prisma.ignoredFile.deleteMany({ where: { id: f.id } });
  }
  return missing;
}

/** Cherche une pochette pour l'album d'un morceau qui vient d'y être déplacé. */
export async function addMissingCover(trackId: string) {
  const track = await prisma.track.findUnique({ where: { id: trackId }, select: { filePath: true, album: true } });
  if (!track || track.album.coverFile) return;
  const meta = await parseFile(track.filePath, { duration: false }).catch(() => null);
  const cover = await saveCover(track.album.id, meta?.common.picture?.[0], path.dirname(track.filePath)).catch(() => null);
  if (cover) await prisma.album.updateMany({ where: { id: track.album.id, coverFile: null }, data: { coverFile: cover } });
}

/** Oublie les corrections d'un titre : relit les tags de son fichier. */
export async function resetTrack(id: string): Promise<boolean> {
  const track = await prisma.track.findUnique({ where: { id }, include: { library: true } });
  const st = track && (await fs.stat(track.filePath).catch(() => null));
  if (!track || !st) return false;
  await prisma.track.update({ where: { id }, data: { edits: Prisma.DbNull } });
  await indexFile(track.library, { path: track.filePath, size: BigInt(st.size), mtime: st.mtime }, id);
  await catalogLock(cleanupOrphans);
  return true;
}

async function scanOne(lib: Library) {
  Object.assign(status, { libraryName: lib.name, processed: 0, total: 0 });
  logger.info({ library: lib.name, path: lib.path }, 'Scan de la bibliothèque musicale');
  try {
    await fs.access(lib.path);
  } catch {
    addError(`Dossier inaccessible : ${lib.path} (disque débranché ?)`);
    return; // on ne supprime rien : souvent temporaire
  }

  const { files, unreadable } = await findFiles(lib, (name) => AUDIO_EXTENSIONS.has(path.extname(name).toLowerCase()));
  const existing = await prisma.track.findMany({
    where: { libraryId: lib.id },
    select: { id: true, filePath: true, fileSize: true, fileMtime: true },
  });
  const ignored = await prisma.ignoredFile.findMany({ where: { libraryId: lib.id }, select: { id: true, filePath: true } });
  if (files.length === 0 && existing.length + ignored.length > 0) {
    // Point de montage vide plutôt que bibliothèque vidée : tout oublier ferait
    // perdre les playlists, les favoris et les corrections.
    addError(`Aucun morceau trouvé dans ${lib.path} : rien n'a été retiré (disque débranché ?)`);
    return;
  }
  const known = new Map(existing.map((t) => [t.filePath, t]));
  const skipped = new Set(ignored.map((f) => f.filePath));

  let failuresInARow = 0;
  for (const file of files) {
    queue.check(lib.id);
    if (skipped.has(file.path)) {
      status.processed++;
      continue;
    }
    const current = known.get(file.path);
    const unchanged = current && current.fileSize === file.size && current.fileMtime.getTime() === file.mtime.getTime();
    if (!unchanged) {
      // Un morceau qui pose problème ne doit pas arrêter tout le scan…
      try {
        await indexFile(lib, file, current?.id ?? null);
        if (current) status.updated++;
        else status.added++;
        failuresInARow = 0;
      } catch (err) {
        queue.check(lib.id);
        addError(`Morceau ignoré : ${path.relative(lib.path, file.path)} (${(err as Error).message.trim().split('\n').pop()})`);
        // … sauf si tout échoue : c'est la base de données ou le disque, inutile d'insister.
        if (++failuresInARow >= 20) throw err;
      }
    }
    status.processed++;
  }

  const onDisk = new Set(files.map((f) => f.path));
  const gone = existing.filter((t) => isGone(t.filePath, onDisk, unreadable)).map((t) => t.id);
  if (gone.length) {
    await prisma.track.deleteMany({ where: { id: { in: gone } } });
    status.removed += gone.length;
  }
  await prisma.ignoredFile.deleteMany({ where: { id: { in: ignored.filter((f) => isGone(f.filePath, onDisk, unreadable)).map((f) => f.id) } } });
  await catalogLock(cleanupOrphans);
  await prisma.library.update({ where: { id: lib.id }, data: { lastScanAt: new Date() } });
}

interface ScanJob {
  libraryId?: string;
  /** Seulement retirer les albums et artistes sans morceau (après une suppression). */
  cleanupOnly?: boolean;
}

async function runJob(job: ScanJob) {
  forgetCatalogCache();
  try {
    if (!job.cleanupOnly) {
      const libs = await prisma.library.findMany({ where: job.libraryId ? { id: job.libraryId } : {} });
      for (const lib of libs) {
        try {
          await scanOne(lib);
        } catch (err) {
          if (!(err instanceof ScanStopped)) throw err;
          logger.info({ library: lib.name }, 'Scan arrêté à la demande');
          if (queue.isStopping) break;
        }
      }
    }
    if (!job.libraryId) await catalogLock(cleanupOrphans);
  } catch (err) {
    logger.error({ err }, 'Scan interrompu');
    addError(`Scan interrompu : ${(err as Error).message}`);
  }
}

// Trace régulière dans le journal : un scan long ou bloqué s'y repère tout de suite.
let progressTimer: ReturnType<typeof setInterval> | undefined;

const queue: ScanQueue<ScanJob> = new ScanQueue<ScanJob>(runJob, {
  onStart: () => {
    Object.assign(status, { running: true, added: 0, updated: 0, removed: 0, errors: [], startedAt: new Date().toISOString(), finishedAt: null });
    progressTimer = setInterval(() => {
      const { libraryName, phase, folders, found, currentPath, processed, total } = status;
      logger.info({ library: libraryName, phase, folders, found, currentPath, processed, total }, 'Scan en cours');
    }, 30_000);
  },
  onEnd: () => {
    clearInterval(progressTimer);
    Object.assign(status, { running: false, phase: 'idle', libraryName: null, currentPath: null, finishedAt: new Date().toISOString() });
    logger.info({ added: status.added, updated: status.updated, removed: status.removed, errors: status.errors.length }, 'Scan terminé');
  },
});

/** Lance un scan en arrière-plan, ou le met en attente ; false s'il est déjà en cours ou prévu. */
export const startScan = (job: ScanJob = {}): boolean => queue.add(job);
export const stopScan = (): void => queue.stop();
/** À appeler quand une bibliothèque est supprimée : arrête son scan s'il tourne. */
export const forgetLibrary = (libraryId: string): void => queue.removeLibrary(libraryId);
