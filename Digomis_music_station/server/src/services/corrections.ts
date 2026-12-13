// Noms corrigés dans l'appli. Les fichiers ne sont jamais modifiés : les scans
// traduisent les noms lus dans les tags avec ces tables.
import { prisma } from '../config/db.js';

/** Corrections d'un titre (Track.edits) : seulement les champs modifiés. */
export interface TrackEdits {
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  trackNumber?: number | null;
  discNumber?: number | null;
}

export interface Renames {
  artists: Map<string, string>;
  /** Clé : albumKey(artiste, titre). */
  albums: Map<string, [artist: string, title: string]>;
}

export const albumKey = (artist: string, title: string) => JSON.stringify([artist, title]);

export async function loadRenames(): Promise<Renames> {
  const [artists, albums] = await Promise.all([prisma.artistRename.findMany(), prisma.albumRename.findMany()]);
  return {
    artists: new Map(artists.map((a) => [a.from, a.to])),
    albums: new Map(albums.map((a) => [albumKey(a.fromArtist, a.fromTitle), [a.toArtist, a.toTitle]])),
  };
}

/** Artiste et titre d'album à utiliser pour ceux lus dans un fichier. */
export function albumAfterRenames(renames: Renames, artist: string, title: string): [string, string] {
  const known = renames.artists.get(artist) ?? artist;
  return renames.albums.get(albumKey(known, title)) ?? [known, title];
}

// Un scan et une correction ne touchent jamais au catalogue en même temps : sinon
// un morceau pourrait être rangé dans un album qui vient d'être réuni à un autre.
let tail: Promise<unknown> = Promise.resolve();
export function catalogLock<T>(work: () => Promise<T>): Promise<T> {
  const result = tail.then(work);
  tail = result.catch(() => {});
  return result;
}
