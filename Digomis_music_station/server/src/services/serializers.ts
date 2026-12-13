// Conversion des lignes Prisma vers les types publics de l'API.
import type { AlbumSummary, ArtistSummary, Track as TrackDto } from '@digomis-music/shared';
import type { Prisma } from '../generated/prisma/client.js';

/** include Prisma pour obtenir un morceau complet (+ favori de l'utilisateur). */
export const trackInclude = (userId: string) =>
  ({
    album: { select: { title: true, coverFile: true } },
    artist: { select: { name: true } },
    favorites: { where: { userId }, select: { userId: true } },
  }) satisfies Prisma.TrackInclude;

type TrackRow = Prisma.TrackGetPayload<{ include: ReturnType<typeof trackInclude> }>;

export function toTrack(t: TrackRow): TrackDto {
  return {
    id: t.id,
    title: t.title,
    albumId: t.albumId,
    albumTitle: t.album.title,
    artistId: t.artistId,
    artistName: t.artist.name,
    trackNumber: t.trackNumber,
    discNumber: t.discNumber,
    duration: t.duration,
    format: t.format,
    fileSize: Number(t.fileSize),
    hasCover: Boolean(t.album.coverFile),
    favorite: t.favorites.length > 0,
  };
}

export const albumInclude = {
  artist: { select: { name: true } },
  _count: { select: { tracks: true } },
} satisfies Prisma.AlbumInclude;

type AlbumRow = Prisma.AlbumGetPayload<{ include: typeof albumInclude }>;

export function toAlbum(a: AlbumRow): AlbumSummary {
  return {
    id: a.id,
    title: a.title,
    artistId: a.artistId,
    artistName: a.artist.name,
    year: a.year,
    hasCover: Boolean(a.coverFile),
    trackCount: a._count.tracks,
  };
}

export const artistInclude = {
  _count: { select: { albums: true } },
  albums: { where: { coverFile: { not: null } }, select: { id: true }, take: 1 },
} satisfies Prisma.ArtistInclude;

type ArtistRow = Prisma.ArtistGetPayload<{ include: typeof artistInclude }>;

export function toArtist(a: ArtistRow): ArtistSummary {
  return { id: a.id, name: a.name, albumCount: a._count.albums, coverAlbumId: a.albums[0]?.id ?? null };
}

/** Ordre naturel d'un album : disque, piste, titre. */
export const trackOrder = [
  { discNumber: { sort: 'asc', nulls: 'first' } },
  { trackNumber: { sort: 'asc', nulls: 'last' } },
  { title: 'asc' },
] satisfies Prisma.TrackOrderByWithRelationInput[];
