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
import { removeCover, saveCover } from './covers.js';
import type { Library } from '../generated/prisma/client.js';

export const AUDIO_EXTENSIONS = new Set(['.mp3', '.flac', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.wav', '.wma', '.aiff', '.alac']);

const status: ScanStatus = {
  running: false,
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
export const getScanStatus = (): ScanStatus => ({ ...status, errors: [...status.errors] });

const SKIP_DIRS = /^(\.|@eaDir$|#recycle$|\$RECYCLE\.BIN$|System Volume Information$|lost\+found$)/i;

interface FoundFile {
  path: string;
  size: bigint;
  mtime: Date;
}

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
    if (entry.isDirectory()) await walk(full, out);
    else if (entry.isFile() && AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      const st = await fs.stat(full).catch(() => null);
      if (st) out.push({ path: full, size: BigInt(st.size), mtime: st.mtime });
    }
  }
  return out;
}

// Caches pour éviter des milliers de requêtes identiques pendant un scan.
const artistCache = new Map<string, string>();
const albumCache = new Map<string, { id: string; hasCover: boolean }>();

async function artistId(name: string): Promise<string> {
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

async function indexFile(lib: Library, file: FoundFile, existingId: string | null) {
  let meta: IAudioMetadata | null = null;
  try {
    meta = await parseFile(file.path, { duration: false, skipCovers: false });
  } catch (err) {
    status.errors.push(`Tags illisibles : ${path.relative(lib.path, file.path)} (${(err as Error).message})`);
  }
  const t = describeTrack(file.path, meta);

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
    status.updated++;
  } else {
    await prisma.track.create({ data: { ...data, filePath: file.path } });
    status.added++;
  }
}

/** Supprime albums puis artistes devenus vides (et leurs pochettes). */
async function cleanupOrphans() {
  const emptyAlbums = await prisma.album.findMany({ where: { tracks: { none: {} } }, select: { id: true, coverFile: true } });
  for (const a of emptyAlbums) await removeCover(a.coverFile);
  await prisma.album.deleteMany({ where: { id: { in: emptyAlbums.map((a) => a.id) } } });
  await prisma.artist.deleteMany({ where: { albums: { none: {} }, tracks: { none: {} } } });
}

async function scanOne(lib: Library) {
  Object.assign(status, { libraryName: lib.name, processed: 0, total: 0 });
  logger.info({ library: lib.name, path: lib.path }, 'Scan de la bibliothèque musicale');
  try {
    await fs.access(lib.path);
  } catch {
    status.errors.push(`Dossier inaccessible : ${lib.path} (disque débranché ?)`);
    return; // on ne supprime rien : souvent temporaire
  }

  const files = await walk(lib.path);
  const existing = await prisma.track.findMany({
    where: { libraryId: lib.id },
    select: { id: true, filePath: true, fileSize: true, fileMtime: true },
  });
  const known = new Map(existing.map((t) => [t.filePath, t]));
  status.total = files.length;

  for (const file of files) {
    const current = known.get(file.path);
    const unchanged = current && current.fileSize === file.size && current.fileMtime.getTime() === file.mtime.getTime();
    if (!unchanged) await indexFile(lib, file, current?.id ?? null);
    status.processed++;
  }

  const onDisk = new Set(files.map((f) => f.path));
  const gone = existing.filter((t) => !onDisk.has(t.filePath)).map((t) => t.id);
  if (gone.length) {
    await prisma.track.deleteMany({ where: { id: { in: gone } } });
    status.removed += gone.length;
  }
  await cleanupOrphans();
  await prisma.library.update({ where: { id: lib.id }, data: { lastScanAt: new Date() } });
}

/** Lance le scan en arrière-plan ; false si un scan est déjà en cours. */
export function startScan(opts: { libraryId?: string } = {}): boolean {
  if (status.running) return false;
  Object.assign(status, {
    running: true, added: 0, updated: 0, removed: 0, errors: [], startedAt: new Date().toISOString(), finishedAt: null,
  });
  artistCache.clear();
  albumCache.clear();

  (async () => {
    try {
      const libs = await prisma.library.findMany({ where: opts.libraryId ? { id: opts.libraryId } : {} });
      for (const lib of libs) await scanOne(lib);
      if (!opts.libraryId) await cleanupOrphans();
    } catch (err) {
      logger.error({ err }, 'Scan interrompu');
      status.errors.push(`Scan interrompu : ${(err as Error).message}`);
    } finally {
      Object.assign(status, { running: false, libraryName: null, finishedAt: new Date().toISOString() });
      logger.info({ added: status.added, updated: status.updated, removed: status.removed }, 'Scan terminé');
    }
  })();
  return true;
}
