// Classement à la main (admins) : films, séries, collections.
import { Router } from 'express';
import path from 'path';
import { z } from 'zod';
import type { DuplicatesData, LibraryFile } from '@digomis-videoclub/shared';
import { prisma } from '../config/db.js';
import { badRequest, notFound } from '../utils/errors.js';
import { sortTitle } from '../utils/parse.js';
import { findDuplicates } from '../services/duplicates.js';
import { ignoreFiles, moveToMovies, moveToSeries, previewSeries } from '../services/organize.js';
import { restoreFiles } from '../services/scanner.js';

const router = Router();

const MAX_ITEMS = 500;
const title = z.string().trim().min(1, 'Titre requis').max(200);
const ref = z.object({ kind: z.enum(['movie', 'episode', 'unsorted']), id: z.string().uuid() });
const distinct = (items: { id: string }[]) => new Set(items.map((i) => i.id)).size === items.length;
const refs = z.array(ref).min(1, 'Aucun fichier choisi').max(MAX_ITEMS).refine(distinct, 'Fichier en double');
const numberedRefs = z
  .array(ref.extend({ season: z.number().int().min(0).max(999), episode: z.number().int().min(0).max(9999) }))
  .min(1, 'Aucun fichier choisi')
  .max(MAX_ITEMS)
  .refine(distinct, 'Fichier en double');

// ── Fichiers non classés ─────────────────────────────────────
const listed = { include: { library: true }, orderBy: { filePath: 'asc' } } as const;
const toLibraryFile = (f: { id: string; filePath: string; fileSize: bigint; library: { name: string; path: string } }): LibraryFile => ({
  id: f.id,
  fileName: path.basename(f.filePath),
  folder: path.relative(f.library.path, path.dirname(f.filePath)),
  libraryName: f.library.name,
  fileSize: f.fileSize.toString(),
});

router.get('/unsorted', async (_req, res) => {
  res.json({ files: (await prisma.unsortedFile.findMany(listed)).map(toLibraryFile) });
});

// ── Retirer du catalogue, remettre (le disque n'est jamais touché) ─
router.get('/ignored', async (_req, res) => {
  res.json({ files: (await prisma.ignoredFile.findMany(listed)).map(toLibraryFile) });
});

const ids = z.array(z.string().uuid()).max(MAX_ITEMS);

router.post('/ignored', async (req, res) => {
  const { items, seriesIds } = z
    .object({ items: z.array(ref).max(MAX_ITEMS).default([]), seriesIds: ids.default([]) })
    .parse(req.body);
  if (!items.length && !seriesIds.length) throw badRequest('Aucun élément choisi');
  await ignoreFiles(items, seriesIds);
  res.status(204).end();
});

router.post('/ignored/restore', async (req, res) => {
  await restoreFiles(z.object({ ids: ids.min(1, 'Aucun fichier choisi') }).parse(req.body).ids);
  res.status(204).end();
});

// ── Doublons ─────────────────────────────────────────────────
router.get('/duplicates', async (_req, res) => {
  res.json((await findDuplicates()) satisfies DuplicatesData);
});

// « Ce ne sont pas des doublons » : le groupe n'est plus proposé, tant que ses fichiers restent les mêmes.
router.post('/duplicates/kept', async (req, res) => {
  const key = z.object({ key: z.string().regex(/^[0-9a-f]{64}$/) }).parse(req.body);
  await prisma.keptDuplicate.createMany({ data: key, skipDuplicates: true });
  res.status(204).end();
});

router.delete('/duplicates/kept', async (_req, res) => {
  await prisma.keptDuplicate.deleteMany();
  res.status(204).end();
});

// ── Comptes enfants ──────────────────────────────────────────
router.post('/kids', async (req, res) => {
  const { movieIds, seriesIds, allowed } = z.object({ movieIds: ids.default([]), seriesIds: ids.default([]), allowed: z.boolean() }).parse(req.body);
  if (!movieIds.length && !seriesIds.length) throw badRequest('Aucun élément choisi');
  // $executeRaw : sans toucher à updatedAt, qui range les séries récentes sur l'accueil.
  await prisma.$transaction([
    prisma.$executeRaw`UPDATE "Movie" SET "kidsAllowed" = ${allowed} WHERE id = ANY(${movieIds})`,
    prisma.$executeRaw`UPDATE "Series" SET "kidsAllowed" = ${allowed} WHERE id = ANY(${seriesIds})`,
  ]);
  res.status(204).end();
});

// ── Film ↔ série ─────────────────────────────────────────────
router.post('/organize/preview', async (req, res) => {
  const { items, seriesId } = z.object({ items: refs, seriesId: z.string().uuid().optional() }).parse(req.body);
  res.json(await previewSeries(items, seriesId));
});

router.post('/organize/series', async (req, res) => {
  const input = z
    .object({
      seriesId: z.string().uuid().optional(),
      title: title.optional(),
      lookup: z.boolean().optional(),
      items: numberedRefs,
    })
    .parse(req.body);
  if (!input.seriesId && !input.title) throw badRequest('Donnez un titre à la série, ou choisissez-en une');
  res.json({ seriesId: await moveToSeries(input) });
});

router.post('/organize/movies', async (req, res) => {
  const { items } = z.object({ items: refs }).parse(req.body);
  res.json({ movieIds: await moveToMovies(items) });
});

// ── Renommer ─────────────────────────────────────────────────
const renameSchema = z.object({ title, year: z.number().int().min(1880).max(2100).nullable().optional() });

router.patch('/movies/:id', async (req, res) => {
  const data = renameSchema.parse(req.body);
  const r = await prisma.movie.updateMany({ where: { id: req.params.id }, data: { ...data, sortTitle: sortTitle(data.title) } });
  if (!r.count) throw notFound('Film introuvable');
  res.status(204).end();
});

router.patch('/series/:id', async (req, res) => {
  const data = renameSchema.parse(req.body);
  const r = await prisma.series.updateMany({ where: { id: req.params.id }, data: { ...data, sortTitle: sortTitle(data.title) } });
  if (!r.count) throw notFound('Série introuvable');
  res.status(204).end();
});

// ── Collections ──────────────────────────────────────────────
const movieIds = z.array(z.string().uuid()).min(1, 'Aucun film choisi').max(MAX_ITEMS);

/** Ajoute des films à la suite, par date de sortie ; ignore ceux qui y sont déjà. */
async function addMovies(collectionId: string, ids: string[]) {
  const movies = await prisma.movie.findMany({ where: { id: { in: ids } } });
  if (movies.length !== new Set(ids).size) throw notFound('Un des films a changé entre-temps : rechargez la page');

  const present = await prisma.collectionMovie.findMany({ where: { collectionId }, orderBy: { position: 'desc' } });
  const has = new Set(present.map((p) => p.movieId));
  const date = (m: (typeof movies)[number]) => m.releaseDate ?? (m.year ? `${m.year}` : '9999');
  const added = movies
    .filter((m) => !has.has(m.id))
    .sort((a, b) => date(a).localeCompare(date(b)) || a.sortTitle.localeCompare(b.sortTitle, 'fr', { numeric: true }));
  const start = (present[0]?.position ?? -1) + 1;
  await prisma.collectionMovie.createMany({
    data: added.map((m, i) => ({ collectionId, movieId: m.id, position: start + i })),
    skipDuplicates: true,
  });
  await prisma.collection.update({ where: { id: collectionId }, data: { updatedAt: new Date() } });
}

async function assertCollection(id: string) {
  if (!(await prisma.collection.findUnique({ where: { id } }))) throw notFound('Collection introuvable');
}

router.post('/collections', async (req, res) => {
  const data = z.object({ title, movieIds }).parse(req.body);
  const c = await prisma.collection.create({ data: { title: data.title, sortTitle: sortTitle(data.title) } });
  try {
    await addMovies(c.id, data.movieIds);
  } catch (err) {
    await prisma.collection.delete({ where: { id: c.id } });
    throw err;
  }
  res.status(201).json({ collectionId: c.id });
});

router.patch('/collections/:id', async (req, res) => {
  const data = z.object({ title, overview: z.string().trim().max(2000).nullable().optional() }).parse(req.body);
  const r = await prisma.collection.updateMany({
    where: { id: req.params.id },
    data: {
      title: data.title,
      sortTitle: sortTitle(data.title),
      ...(data.overview !== undefined ? { overview: data.overview || null } : {}),
    },
  });
  if (!r.count) throw notFound('Collection introuvable');
  res.status(204).end();
});

router.delete('/collections/:id', async (req, res) => {
  // Les films restent dans le catalogue.
  const r = await prisma.collection.deleteMany({ where: { id: req.params.id } });
  if (!r.count) throw notFound('Collection introuvable');
  res.status(204).end();
});

router.post('/collections/:id/movies', async (req, res) => {
  const body = z.object({ movieIds }).parse(req.body);
  await assertCollection(req.params.id);
  await addMovies(req.params.id, body.movieIds);
  res.json({ collectionId: req.params.id });
});

router.delete('/collections/:id/movies/:movieId', async (req, res) => {
  await prisma.collectionMovie.deleteMany({ where: { collectionId: req.params.id, movieId: req.params.movieId } });
  res.status(204).end();
});

/** Nouvel ordre complet des films. */
router.put('/collections/:id/order', async (req, res) => {
  const body = z.object({ movieIds }).parse(req.body);
  const collectionId = req.params.id;
  await assertCollection(collectionId);
  await prisma.$transaction(
    body.movieIds.map((movieId, position) =>
      prisma.collectionMovie.updateMany({ where: { collectionId, movieId }, data: { position } }),
    ),
  );
  res.status(204).end();
});

export default router;
