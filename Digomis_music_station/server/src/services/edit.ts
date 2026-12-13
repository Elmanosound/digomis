// Corrections et retraits faits à la main (admins). Seule la base change,
// jamais les fichiers de musique.
import path from 'path';
import type { TrackInfo, TrackInfoDetail } from '@digomis-music/shared';
import { prisma } from '../config/db.js';
import { Prisma } from '../generated/prisma/client.js';
import { badRequest, notFound } from '../utils/errors.js';
import { UNKNOWN_ARTIST, VARIOUS_ARTISTS, sortKey } from '../utils/text.js';
import { catalogLock, type TrackEdits } from './corrections.js';
import { removeCover, saveUploadedCover } from './covers.js';
import { addMissingCover, cleanupOrphans, forgetCatalogCache } from './scanner.js';

type Db = Prisma.TransactionClient;

/** Une correction à la fois, et jamais pendant qu'un scan range un morceau. */
async function change<T>(work: (db: Db) => Promise<T>): Promise<T> {
  return catalogLock(async () => {
    const result = await prisma.$transaction(work, { timeout: 60_000 });
    await cleanupOrphans();
    forgetCatalogCache();
    return result;
  });
}

/** L'artiste demandé, créé au besoin. Son nom redevient utilisable s'il avait été remplacé par un autre. */
async function useArtist(db: Db, name: string) {
  await db.artistRename.deleteMany({ where: { from: name } });
  return db.artist.upsert({ where: { name }, update: {}, create: { name, sortName: sortKey(name) } });
}

/** Range les morceaux de `fromId` dans `toId`, puis supprime `fromId`. */
async function mergeAlbums(db: Db, fromId: string, toId: string) {
  const [from, to] = await Promise.all([
    db.album.findUniqueOrThrow({ where: { id: fromId } }),
    db.album.findUniqueOrThrow({ where: { id: toId } }),
  ]);
  await db.track.updateMany({ where: { albumId: fromId }, data: { albumId: toId } });
  const takeCover = !to.coverFile && from.coverFile;
  await db.album.update({
    where: { id: toId },
    data: { year: to.year ?? from.year, genre: to.genre ?? from.genre, coverFile: takeCover ? from.coverFile : to.coverFile },
  });
  // Sans pochette ni morceau, il sera supprimé avec les albums vides (pochette comprise s'il en garde une).
  if (takeCover) await db.album.update({ where: { id: fromId }, data: { coverFile: null } });
}

// ── Artistes ─────────────────────────────────────────────────
async function renameArtistTags(db: Db, from: string, to: string) {
  await db.artistRename.deleteMany({ where: { from: to } });
  await db.artistRename.updateMany({ where: { to: from }, data: { to } });
  await db.artistRename.upsert({ where: { from }, update: { to }, create: { from, to } });

  // Albums déjà renommés de cet artiste.
  await db.albumRename.updateMany({ where: { toArtist: from }, data: { toArtist: to } });
  const mine = await db.albumRename.findMany({ where: { fromArtist: from } });
  await db.albumRename.deleteMany({ where: { fromArtist: from } });
  await db.albumRename.createMany({
    data: mine.map((r) => ({ ...r, fromArtist: to })).filter((r) => r.fromArtist !== r.toArtist || r.fromTitle !== r.toTitle),
    skipDuplicates: true,
  });
}

/** Renomme un artiste partout ; le réunit à celui qui porte déjà ce nom. */
export function editArtist(id: string, name: string): Promise<{ artistId: string; merged: boolean }> {
  return change(async (db) => {
    const artist = await db.artist.findUnique({ where: { id }, include: { albums: true } });
    if (!artist) throw notFound('Artiste introuvable');
    if (artist.name === name) return { artistId: id, merged: false };
    if ([UNKNOWN_ARTIST, VARIOUS_ARTISTS].includes(artist.name)) {
      throw badRequest(`« ${artist.name} » regroupe des morceaux sans rapport : corrigez plutôt leurs albums ou leurs titres`);
    }
    await renameArtistTags(db, artist.name, name);
    const other = await db.artist.findUnique({ where: { name }, include: { albums: true } });
    if (!other) {
      await db.artist.update({ where: { id }, data: { name, sortName: sortKey(name) } });
      return { artistId: id, merged: false };
    }
    for (const album of artist.albums) {
      const same = other.albums.find((a) => a.title === album.title);
      if (same) await mergeAlbums(db, album.id, same.id);
      else await db.album.update({ where: { id: album.id }, data: { artistId: other.id } });
    }
    await db.track.updateMany({ where: { artistId: id }, data: { artistId: other.id } });
    return { artistId: other.id, merged: true };
  });
}

// ── Albums ───────────────────────────────────────────────────
async function renameAlbumTags(db: Db, from: { artist: string; title: string }, to: { artist: string; title: string }) {
  const target = { toArtist: to.artist, toTitle: to.title };
  await db.albumRename.updateMany({ where: { toArtist: from.artist, toTitle: from.title }, data: target });
  const key = { fromArtist: from.artist, fromTitle: from.title };
  await db.albumRename.upsert({ where: { fromArtist_fromTitle: key }, update: target, create: { ...key, ...target } });
  await db.albumRename.deleteMany({ where: { fromArtist: to.artist, fromTitle: to.title } });
}

export interface AlbumInfo {
  title: string;
  artist: string;
  year: number | null;
  genre: string | null;
}

/** Corrige un album ; le réunit à celui qui a déjà ce titre et cet artiste. */
export function editAlbum(id: string, info: AlbumInfo): Promise<{ albumId: string; merged: boolean }> {
  return change(async (db) => {
    const album = await db.album.findUnique({ where: { id }, include: { artist: true } });
    if (!album) throw notFound('Album introuvable');
    const from = { artist: album.artist.name, title: album.title };
    const data = { year: info.year, genre: info.genre };
    if (from.artist === info.artist && from.title === info.title) {
      await db.album.update({ where: { id }, data });
      return { albumId: id, merged: false };
    }

    const artist = from.artist === info.artist ? album.artist : await useArtist(db, info.artist);
    await renameAlbumTags(db, from, info);
    // Les morceaux signés de l'ancien artiste suivent, sauf si l'album devient une compilation.
    if (artist.id !== album.artistId && info.artist !== VARIOUS_ARTISTS) {
      const tracks = await db.track.findMany({ where: { albumId: id, artistId: album.artistId }, select: { id: true, edits: true } });
      for (const t of tracks) {
        await db.track.update({ where: { id: t.id }, data: { artistId: artist.id, edits: { ...(t.edits as TrackEdits | null), artist: info.artist } } });
      }
    }
    const other = await db.album.findUnique({ where: { artistId_title: { artistId: artist.id, title: info.title } } });
    if (other && other.id !== id) {
      await db.album.update({ where: { id }, data });
      await mergeAlbums(db, id, other.id);
      return { albumId: other.id, merged: true };
    }
    await db.album.update({ where: { id }, data: { ...data, title: info.title, sortTitle: sortKey(info.title), artistId: artist.id } });
    return { albumId: id, merged: false };
  });
}

/** Remplace la pochette d'un album. */
export async function setCover(albumId: string, image: Buffer): Promise<void> {
  await catalogLock(async () => {
    const album = await prisma.album.findUnique({ where: { id: albumId } });
    if (!album) throw notFound('Album introuvable');
    const coverFile = await saveUploadedCover(albumId, image);
    if (!coverFile) throw badRequest('Image non reconnue : choisissez un JPEG, un PNG ou un WebP');
    await prisma.album.update({ where: { id: albumId }, data: { coverFile } });
    await removeCover(album.coverFile);
    forgetCatalogCache();
  });
}

// ── Titres ───────────────────────────────────────────────────
const withNames = { artist: true, album: { include: { artist: true } } } satisfies Prisma.TrackInclude;

const infoOf = (t: Prisma.TrackGetPayload<{ include: typeof withNames }>): TrackInfo => ({
  title: t.title,
  artist: t.artist.name,
  album: t.album.title,
  albumArtist: t.album.artist.name,
  trackNumber: t.trackNumber,
  discNumber: t.discNumber,
});

export async function getTrackInfo(id: string): Promise<TrackInfoDetail> {
  const t = await prisma.track.findUnique({ where: { id }, include: withNames });
  if (!t) throw notFound('Morceau introuvable');
  return { ...infoOf(t), fileName: path.basename(t.filePath), edited: t.edits !== null };
}

/** Corrige un titre ; seuls les champs changés sont retenus, les autres suivent toujours les tags. */
export async function editTrack(id: string, info: TrackInfo): Promise<void> {
  const moved = await change(async (db) => {
    const t = await db.track.findUnique({ where: { id }, include: withNames });
    if (!t) throw notFound('Morceau introuvable');
    const before = infoOf(t);
    const edits: TrackEdits = { ...(t.edits as TrackEdits | null) };
    const data: Prisma.TrackUncheckedUpdateInput = {};
    if (info.title !== before.title) data.title = edits.title = info.title;
    if (info.trackNumber !== before.trackNumber) data.trackNumber = edits.trackNumber = info.trackNumber;
    if (info.discNumber !== before.discNumber) data.discNumber = edits.discNumber = info.discNumber;
    if (info.artist !== before.artist) {
      edits.artist = info.artist;
      data.artistId = (await useArtist(db, info.artist)).id;
    }
    const move = info.album !== before.album || info.albumArtist !== before.albumArtist;
    if (move) {
      Object.assign(edits, { album: info.album, albumArtist: info.albumArtist });
      const artist = await useArtist(db, info.albumArtist);
      await db.albumRename.deleteMany({ where: { fromArtist: info.albumArtist, fromTitle: info.album } });
      const album = await db.album.upsert({
        where: { artistId_title: { artistId: artist.id, title: info.album } },
        update: {},
        create: { title: info.album, sortTitle: sortKey(info.album), artistId: artist.id, year: t.year, genre: t.genre },
      });
      data.albumId = album.id;
    }
    if (Object.keys(data).length) await db.track.update({ where: { id }, data: { ...data, edits: { ...edits } } });
    return move;
  });
  if (moved) await addMissingCover(id);
}

// ── Retirer du catalogue ─────────────────────────────────────
/** Retire des titres et des albums entiers ; les scans ignoreront leurs fichiers. */
export function ignoreTracks(trackIds: string[], albumIds: string[]): Promise<number> {
  return change(async (db) => {
    const tracks = await db.track.findMany({
      where: { OR: [{ id: { in: trackIds } }, { albumId: { in: albumIds } }] },
      select: { id: true, libraryId: true, filePath: true, fileSize: true, edits: true },
    });
    await db.ignoredFile.createMany({
      data: tracks.map(({ id: _, edits, ...f }) => ({ ...f, edits: edits ?? Prisma.DbNull })),
      skipDuplicates: true,
    });
    await db.track.deleteMany({ where: { id: { in: tracks.map((t) => t.id) } } });
    return tracks.length;
  });
}
