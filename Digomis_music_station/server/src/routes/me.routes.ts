// Données personnelles : favoris, historique d'écoute, playlists.
import { Router } from 'express';
import { z } from 'zod';
import type { PlaylistDetail, PlaylistSummary, Track } from '@digomis-music/shared';
import { prisma } from '../config/db.js';
import { badRequest, notFound } from '../utils/errors.js';
import { toTrack, trackInclude } from '../services/serializers.js';

const router = Router();
const uuid = z.string().uuid();

// ── Favoris ──────────────────────────────────────────────────
router.get('/favorites', async (req, res) => {
  const userId = req.user!.id;
  const favs = await prisma.favorite.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: { track: { include: trackInclude(userId) } },
  });
  res.json({ tracks: favs.map((f) => toTrack(f.track)) satisfies Track[] });
});

router.put('/favorites/:trackId', async (req, res) => {
  const trackId = uuid.parse(req.params.trackId);
  const { favorite } = z.object({ favorite: z.boolean() }).parse(req.body);
  const userId = req.user!.id;
  if (favorite) {
    if (!(await prisma.track.findUnique({ where: { id: trackId } }))) throw notFound('Morceau introuvable');
    await prisma.favorite.upsert({ where: { userId_trackId: { userId, trackId } }, update: {}, create: { userId, trackId } });
  } else {
    await prisma.favorite.deleteMany({ where: { userId, trackId } });
  }
  res.status(204).end();
});

// ── Historique ───────────────────────────────────────────────
// Appelé par le lecteur quand un morceau a été écouté (30 s ou la moitié) ;
// `playedAt` pour une écoute hors connexion, envoyée au retour du réseau.
router.post('/history', async (req, res) => {
  const { trackId, playedAt } = z.object({ trackId: uuid, playedAt: z.iso.datetime().optional() }).parse(req.body);
  const userId = req.user!.id;
  const now = new Date();
  const at = playedAt && new Date(playedAt) < now ? new Date(playedAt) : now;
  // Évite les doublons si le lecteur renvoie deux fois le même événement.
  const last = await prisma.playHistory.findFirst({ where: { userId, playedAt: { lte: at } }, orderBy: { playedAt: 'desc' } });
  if (!(last && last.trackId === trackId && at.getTime() - last.playedAt.getTime() < 30_000)) {
    await prisma.playHistory.create({ data: { userId, trackId, playedAt: at } }).catch(() => {
      throw notFound('Morceau introuvable');
    });
  }
  res.status(204).end();
});

router.get('/history', async (req, res) => {
  const userId = req.user!.id;
  const rows = await prisma.playHistory.findMany({
    where: { userId },
    orderBy: { playedAt: 'desc' },
    take: 100,
    include: { track: { include: trackInclude(userId) } },
  });
  res.json({ items: rows.map((r) => ({ playedAt: r.playedAt.toISOString(), track: toTrack(r.track) })) });
});

// ── Playlists (personnelles) ─────────────────────────────────
async function ownPlaylist(id: string, userId: string) {
  const p = await prisma.playlist.findFirst({ where: { id, userId } });
  if (!p) throw notFound('Playlist introuvable');
  return p;
}

async function summaries(userId: string, ids?: string[]): Promise<PlaylistSummary[]> {
  const lists = await prisma.playlist.findMany({
    where: { userId, ...(ids ? { id: { in: ids } } : {}) },
    orderBy: { updatedAt: 'desc' },
    include: {
      entries: { orderBy: { position: 'asc' }, select: { track: { select: { duration: true, albumId: true, album: { select: { coverFile: true } } } } } },
    },
  });
  return lists.map((p) => ({
    id: p.id,
    name: p.name,
    trackCount: p.entries.length,
    duration: p.entries.reduce((s, e) => s + e.track.duration, 0),
    coverAlbumIds: [...new Set(p.entries.filter((e) => e.track.album.coverFile).map((e) => e.track.albumId))].slice(0, 4),
    updatedAt: p.updatedAt.toISOString(),
  }));
}

router.get('/playlists', async (req, res) => {
  res.json({ playlists: await summaries(req.user!.id) });
});

const nameSchema = z.object({ name: z.string().trim().min(1, 'Nom requis').max(100) });

router.post('/playlists', async (req, res) => {
  const { name } = nameSchema.parse(req.body);
  const trackIds = z.array(uuid).max(1000).default([]).parse(req.body?.trackIds);
  const p = await prisma.playlist.create({
    data: { userId: req.user!.id, name, entries: { create: trackIds.map((trackId, position) => ({ trackId, position })) } },
  });
  res.status(201).json({ playlist: (await summaries(req.user!.id, [p.id]))[0] });
});

router.get('/playlists/:id', async (req, res) => {
  const userId = req.user!.id;
  const p = await ownPlaylist(uuid.parse(req.params.id), userId);
  const [summary] = await summaries(userId, [p.id]);
  const entries = await prisma.playlistTrack.findMany({
    where: { playlistId: p.id },
    orderBy: { position: 'asc' },
    include: { track: { include: trackInclude(userId) } },
  });
  const body: PlaylistDetail = { ...summary, entries: entries.map((e) => ({ entryId: e.id, track: toTrack(e.track) })) };
  res.json(body);
});

router.patch('/playlists/:id', async (req, res) => {
  const p = await ownPlaylist(uuid.parse(req.params.id), req.user!.id);
  const { name } = nameSchema.parse(req.body);
  await prisma.playlist.update({ where: { id: p.id }, data: { name } });
  res.status(204).end();
});

router.delete('/playlists/:id', async (req, res) => {
  const p = await ownPlaylist(uuid.parse(req.params.id), req.user!.id);
  await prisma.playlist.delete({ where: { id: p.id } });
  res.status(204).end();
});

// Ajouter des morceaux à la fin.
router.post('/playlists/:id/tracks', async (req, res) => {
  const p = await ownPlaylist(uuid.parse(req.params.id), req.user!.id);
  const { trackIds } = z.object({ trackIds: z.array(uuid).min(1).max(1000) }).parse(req.body);
  const found = await prisma.track.count({ where: { id: { in: trackIds } } });
  if (found !== new Set(trackIds).size) throw badRequest('Morceau introuvable');
  const last = await prisma.playlistTrack.aggregate({ where: { playlistId: p.id }, _max: { position: true } });
  const start = (last._max.position ?? -1) + 1;
  await prisma.$transaction([
    prisma.playlistTrack.createMany({ data: trackIds.map((trackId, i) => ({ playlistId: p.id, trackId, position: start + i })) }),
    prisma.playlist.update({ where: { id: p.id }, data: { updatedAt: new Date() } }),
  ]);
  res.status(204).end();
});

// Nouvel ordre complet (après glisser-déposer) : liste des entryId.
router.put('/playlists/:id/order', async (req, res) => {
  const p = await ownPlaylist(uuid.parse(req.params.id), req.user!.id);
  const { entryIds } = z.object({ entryIds: z.array(uuid) }).parse(req.body);
  const current = await prisma.playlistTrack.findMany({ where: { playlistId: p.id }, select: { id: true } });
  const known = new Set(current.map((e) => e.id));
  if (entryIds.length !== known.size || !entryIds.every((id) => known.has(id))) {
    throw badRequest('La liste ne correspond pas au contenu de la playlist');
  }
  await prisma.$transaction(entryIds.map((id, position) => prisma.playlistTrack.update({ where: { id }, data: { position } })));
  res.status(204).end();
});

router.delete('/playlists/:id/entries/:entryId', async (req, res) => {
  const p = await ownPlaylist(uuid.parse(req.params.id), req.user!.id);
  await prisma.playlistTrack.deleteMany({ where: { id: uuid.parse(req.params.entryId), playlistId: p.id } });
  await prisma.playlist.update({ where: { id: p.id }, data: { updatedAt: new Date() } });
  res.status(204).end();
});

export default router;
