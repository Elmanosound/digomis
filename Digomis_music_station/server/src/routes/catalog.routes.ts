// Consultation de la bibliothèque : accueil, albums, artistes, morceaux, recherche.
import { Router } from 'express';
import { z } from 'zod';
import type { AlbumDetail, ArtistDetail, HomeData, Paginated, AlbumSummary, ArtistSummary, SearchResult, Track } from '@digomis-music/shared';
import { prisma } from '../config/db.js';
import { notFound } from '../utils/errors.js';
import {
  albumInclude,
  artistInclude,
  toAlbum,
  toArtist,
  toTrack,
  trackInclude,
  trackOrder,
} from '../services/serializers.js';
import type { Prisma } from '../generated/prisma/client.js';

const router = Router();

const page = z.object({
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['added', 'title', 'artist', 'year']).default('title'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(100),
});

const ci = (q: string) => ({ contains: q, mode: 'insensitive' as const });

// ── Accueil ──────────────────────────────────────────────────
router.get('/home', async (req, res) => {
  const userId = req.user!.id;
  const [history, recentlyAdded, tracks, albums, artists] = await Promise.all([
    prisma.playHistory.findMany({
      where: { userId },
      orderBy: { playedAt: 'desc' },
      take: 200,
      select: { track: { select: { albumId: true } } },
    }),
    prisma.album.findMany({ orderBy: { addedAt: 'desc' }, take: 18, include: albumInclude }),
    prisma.track.count(),
    prisma.album.count(),
    prisma.artist.count({ where: { albums: { some: {} } } }),
  ]);

  // Albums récemment écoutés (sans doublon, dans l'ordre d'écoute).
  const recentIds = [...new Set(history.map((h) => h.track.albumId))].slice(0, 12);
  const recentRows = await prisma.album.findMany({ where: { id: { in: recentIds } }, include: albumInclude });
  const byId = new Map(recentRows.map((a) => [a.id, a]));

  // « À découvrir » : quelques albums au hasard.
  const discoverIds = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Album" ORDER BY random() LIMIT 12`;
  const discover = await prisma.album.findMany({ where: { id: { in: discoverIds.map((d) => d.id) } }, include: albumInclude });

  const body: HomeData = {
    recentlyPlayed: recentIds.flatMap((id) => (byId.has(id) ? [toAlbum(byId.get(id)!)] : [])),
    recentlyAdded: recentlyAdded.map(toAlbum),
    discover: discover.map(toAlbum),
    stats: { tracks, albums, artists },
  };
  res.json(body);
});

// ── Albums ───────────────────────────────────────────────────
router.get('/albums', async (req, res) => {
  const q = page.parse(req.query);
  const where: Prisma.AlbumWhereInput = q.search
    ? { OR: [{ title: ci(q.search) }, { artist: { name: ci(q.search) } }] }
    : {};
  const orderBy: Prisma.AlbumOrderByWithRelationInput[] =
    q.sort === 'added' ? [{ addedAt: 'desc' }]
      : q.sort === 'artist' ? [{ artist: { sortName: 'asc' } }, { year: 'asc' }]
        : q.sort === 'year' ? [{ year: { sort: 'desc', nulls: 'last' } }, { sortTitle: 'asc' }]
          : [{ sortTitle: 'asc' }];
  const [total, rows] = await Promise.all([
    prisma.album.count({ where }),
    prisma.album.findMany({ where, orderBy, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: albumInclude }),
  ]);
  const body: Paginated<AlbumSummary> = { items: rows.map(toAlbum), total, page: q.page, pageSize: q.pageSize };
  res.json(body);
});

router.get('/albums/:id', async (req, res) => {
  const album = await prisma.album.findUnique({ where: { id: req.params.id }, include: albumInclude });
  if (!album) throw notFound('Album introuvable');
  const tracks = await prisma.track.findMany({
    where: { albumId: album.id },
    orderBy: trackOrder,
    include: trackInclude(req.user!.id),
  });
  const body: AlbumDetail = {
    ...toAlbum(album),
    genre: album.genre,
    duration: tracks.reduce((s, t) => s + t.duration, 0),
    tracks: tracks.map(toTrack),
  };
  res.json(body);
});

// ── Artistes ─────────────────────────────────────────────────
router.get('/artists', async (req, res) => {
  const q = page.parse(req.query);
  // Seuls les artistes « d'album » ont une page (pas chaque featuring).
  const where: Prisma.ArtistWhereInput = { albums: { some: {} }, ...(q.search ? { name: ci(q.search) } : {}) };
  const [total, rows] = await Promise.all([
    prisma.artist.count({ where }),
    prisma.artist.findMany({ where, orderBy: { sortName: 'asc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: artistInclude }),
  ]);
  const body: Paginated<ArtistSummary> = { items: rows.map(toArtist), total, page: q.page, pageSize: q.pageSize };
  res.json(body);
});

router.get('/artists/:id', async (req, res) => {
  const userId = req.user!.id;
  const artist = await prisma.artist.findUnique({ where: { id: req.params.id } });
  if (!artist) throw notFound('Artiste introuvable');
  const [albums, plays] = await Promise.all([
    prisma.album.findMany({ where: { artistId: artist.id }, orderBy: [{ year: { sort: 'desc', nulls: 'last' } }, { sortTitle: 'asc' }], include: albumInclude }),
    // Titres les plus écoutés par toute la maison.
    prisma.playHistory.groupBy({
      by: ['trackId'],
      where: { track: { OR: [{ artistId: artist.id }, { album: { artistId: artist.id } }] } },
      _count: { trackId: true },
      orderBy: { _count: { trackId: 'desc' } },
      take: 10,
    }),
  ]);
  let top = await prisma.track.findMany({ where: { id: { in: plays.map((p) => p.trackId) } }, include: trackInclude(userId) });
  top.sort((a, b) => plays.findIndex((p) => p.trackId === a.id) - plays.findIndex((p) => p.trackId === b.id));
  if (top.length === 0) {
    top = await prisma.track.findMany({ where: { artistId: artist.id }, orderBy: { title: 'asc' }, take: 10, include: trackInclude(userId) });
  }
  const body: ArtistDetail = { id: artist.id, name: artist.name, albums: albums.map(toAlbum), topTracks: top.map(toTrack) };
  res.json(body);
});

// ── Morceaux (« Tous les titres ») ───────────────────────────
router.get('/tracks', async (req, res) => {
  const q = page.parse(req.query);
  const where: Prisma.TrackWhereInput = q.search
    ? { OR: [{ title: ci(q.search) }, { artist: { name: ci(q.search) } }, { album: { title: ci(q.search) } }] }
    : {};
  const orderBy: Prisma.TrackOrderByWithRelationInput[] =
    q.sort === 'added' ? [{ addedAt: 'desc' }]
      : q.sort === 'artist' ? [{ artist: { sortName: 'asc' } }, { album: { sortTitle: 'asc' } }, ...trackOrder]
        : [{ title: 'asc' }];
  const [total, rows] = await Promise.all([
    prisma.track.count({ where }),
    prisma.track.findMany({ where, orderBy, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: trackInclude(req.user!.id) }),
  ]);
  const body: Paginated<Track> = { items: rows.map(toTrack), total, page: q.page, pageSize: q.pageSize };
  res.json(body);
});

// ── Recherche globale ────────────────────────────────────────
router.get('/search', async (req, res) => {
  const { q } = z.object({ q: z.string().trim().min(1).max(100) }).parse(req.query);
  const [artists, albums, tracks] = await Promise.all([
    prisma.artist.findMany({ where: { name: ci(q), albums: { some: {} } }, orderBy: { sortName: 'asc' }, take: 12, include: artistInclude }),
    prisma.album.findMany({ where: { title: ci(q) }, orderBy: { sortTitle: 'asc' }, take: 18, include: albumInclude }),
    prisma.track.findMany({ where: { title: ci(q) }, orderBy: { title: 'asc' }, take: 30, include: trackInclude(req.user!.id) }),
  ]);
  const body: SearchResult = { artists: artists.map(toArtist), albums: albums.map(toAlbum), tracks: tracks.map(toTrack) };
  res.json(body);
});

export default router;
