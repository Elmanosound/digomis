// Corrections et retraits à la main (admins). Les fichiers ne sont jamais touchés.
import express, { Router } from 'express';
import path from 'path';
import { z } from 'zod';
import type { LibraryFile } from '@digomis-music/shared';
import { prisma } from '../config/db.js';
import { badRequest, notFound } from '../utils/errors.js';
import { editAlbum, editArtist, editTrack, getTrackInfo, ignoreTracks, setCover } from '../services/edit.js';
import { resetTrack, restoreFiles } from '../services/scanner.js';
import { toTrack, trackInclude } from '../services/serializers.js';

const router = Router();

// Mêmes règles que pour les tags lus par le scan (cleanTag).
const text = (label: string) =>
  z.string().max(300, `${label} : 300 caractères au maximum`).transform((s) => s.replace(/[\0\s]+/g, ' ').trim()).refine(Boolean, `${label} requis`);
const number = z.number().int().min(0).max(9999).nullable();
const uuid = z.string().uuid();

async function sendTrack(id: string, userId: string, res: express.Response) {
  const t = await prisma.track.findUnique({ where: { id }, include: trackInclude(userId) });
  if (!t) throw notFound('Morceau introuvable');
  res.json({ track: toTrack(t) });
}

// ── Corriger ─────────────────────────────────────────────────
router.get('/tracks/:id', async (req, res) => {
  res.json(await getTrackInfo(uuid.parse(req.params.id)));
});

router.patch('/tracks/:id', async (req, res) => {
  const id = uuid.parse(req.params.id);
  const info = z
    .object({ title: text('Titre'), artist: text('Artiste'), album: text('Album'), albumArtist: text('Artiste de l’album'), trackNumber: number, discNumber: number })
    .parse(req.body);
  await editTrack(id, info);
  await sendTrack(id, req.user!.id, res);
});

router.post('/tracks/:id/reset', async (req, res) => {
  const id = uuid.parse(req.params.id);
  if (!(await resetTrack(id))) throw notFound('Fichier introuvable sur le disque');
  await sendTrack(id, req.user!.id, res);
});

router.patch('/albums/:id', async (req, res) => {
  const info = z
    .object({
      title: text('Titre'),
      artist: text('Artiste'),
      year: z.number().int().min(1000, 'Année invalide').max(2100, 'Année invalide').nullable(),
      genre: z.string().trim().max(100).nullable().transform((g) => g || null),
    })
    .parse(req.body);
  res.json(await editAlbum(uuid.parse(req.params.id), info));
});

router.put('/albums/:id/cover', express.raw({ type: 'image/*', limit: '8mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body)) throw badRequest('Image manquante');
  await setCover(uuid.parse(req.params.id), req.body);
  res.status(204).end();
});

router.patch('/artists/:id', async (req, res) => {
  const { name } = z.object({ name: text('Nom') }).parse(req.body);
  res.json(await editArtist(uuid.parse(req.params.id), name));
});

// ── Retirer du catalogue, remettre ───────────────────────────
const ids = z.array(uuid).max(500);

router.get('/ignored', async (_req, res) => {
  const files = await prisma.ignoredFile.findMany({ include: { library: true }, orderBy: { filePath: 'asc' } });
  const body: LibraryFile[] = files.map((f) => ({
    id: f.id,
    fileName: path.basename(f.filePath),
    folder: path.relative(f.library.path, path.dirname(f.filePath)),
    libraryName: f.library.name,
    fileSize: f.fileSize.toString(),
  }));
  res.json({ files: body });
});

router.post('/ignored', async (req, res) => {
  const { trackIds, albumIds } = z.object({ trackIds: ids.default([]), albumIds: ids.default([]) }).parse(req.body);
  if (!trackIds.length && !albumIds.length) throw badRequest('Aucun élément choisi');
  res.json({ removed: await ignoreTracks(trackIds, albumIds) });
});

router.post('/ignored/restore', async (req, res) => {
  const missing = await restoreFiles(z.object({ ids: ids.min(1, 'Aucun fichier choisi') }).parse(req.body).ids);
  res.json({ missing });
});

export default router;
