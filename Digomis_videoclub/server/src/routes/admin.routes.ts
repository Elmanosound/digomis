// Administration : bibliothèques, scans, explorateur de dossiers, identification TMDB.
import { Router } from 'express';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { z } from 'zod';
import type { BrowseResult, Library } from '@digomis-videoclub/shared';
import { prisma } from '../config/db.js';
import { env, tmdbEnabled } from '../config/env.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { isAllowedMediaPath } from '../utils/paths.js';
import { forgetLibrary, getScanStatus, startScan, stopScan } from '../services/scanner.js';
import { countFilesIn, excludeFolder, includeFolder } from '../services/exclusions.js';
import { deleteLibrary } from '../services/organize.js';
import { matchMovie, matchSeries } from '../services/metadata.js';
import { searchMovies, searchSeries } from '../services/tmdb.js';

const router = Router();

async function assertDirectory(p: string) {
  if (!path.isAbsolute(p)) throw badRequest('Le chemin doit être absolu (ex. /mnt/media/Films)');
  if (!isAllowedMediaPath(p)) throw forbidden(`Chemin hors des dossiers autorisés (MEDIA_ROOTS : ${env.MEDIA_ROOTS.join(', ')})`);
  const stat = await fs.stat(p).catch(() => null);
  if (!stat?.isDirectory()) throw badRequest(`Dossier introuvable : ${p}`);
}

// ── Bibliothèques ────────────────────────────────────────────
router.get('/libraries', async (_req, res) => {
  const libs = await prisma.library.findMany({
    orderBy: { createdAt: 'asc' },
    include: { excluded: { orderBy: { path: 'asc' } }, _count: { select: { movies: true, series: true, unsorted: true, ignored: true } } },
  });
  const unmatched = await Promise.all(
    libs.map(async (l) => {
      const where = { libraryId: l.id, matched: false };
      return (await prisma.movie.count({ where })) + (await prisma.series.count({ where }));
    }),
  );
  const body: Library[] = libs.map((l, i) => ({
    id: l.id,
    name: l.name,
    path: l.path,
    type: l.type as Library['type'],
    createdAt: l.createdAt.toISOString(),
    lastScanAt: l.lastScanAt?.toISOString() ?? null,
    movieCount: l._count.movies,
    seriesCount: l._count.series,
    unmatchedCount: unmatched[i],
    unsortedCount: l._count.unsorted,
    ignoredCount: l._count.ignored,
    excluded: l.excluded.map((e) => ({ id: e.id, folder: path.relative(l.path, e.path) })),
  }));
  res.json({ libraries: body });
});

const librarySchema = z.object({
  name: z.string().trim().min(1, 'Nom requis').max(80),
  path: z.string().trim().min(1, 'Chemin requis'),
  type: z.enum(['movies', 'series']),
});

router.post('/libraries', async (req, res) => {
  const data = librarySchema.parse(req.body);
  const resolved = path.resolve(data.path);
  await assertDirectory(resolved);
  if (await prisma.library.findFirst({ where: { path: resolved } })) {
    throw conflict('Ce dossier est déjà une bibliothèque');
  }
  const lib = await prisma.library.create({ data: { ...data, path: resolved } });
  startScan({ libraryId: lib.id });
  res.status(201).json({ library: lib });
});

router.patch('/libraries/:id', async (req, res) => {
  const data = librarySchema.pick({ name: true, path: true }).partial().parse(req.body);
  if (data.path) {
    data.path = path.resolve(data.path);
    await assertDirectory(data.path);
  }
  const lib = await prisma.library.update({ where: { id: req.params.id }, data }).catch(() => null);
  if (!lib) throw notFound('Bibliothèque introuvable');
  res.json({ library: lib });
});

router.delete('/libraries/:id', async (req, res) => {
  // Supprime seulement l'index du Videoclub : les fichiers du NAS ne sont jamais touchés.
  if (!(await deleteLibrary(req.params.id))) throw notFound('Bibliothèque introuvable');
  forgetLibrary(req.params.id);
  res.status(204).end();
});

// ── Dossiers exclus ──────────────────────────────────────────
const folderPath = z.string().trim().min(1, 'Chemin requis').refine(path.isAbsolute, 'Le chemin doit être absolu').transform((p) => path.resolve(p));

router.get('/libraries/:id/excluded/preview', async (req, res) => {
  const { path: folder } = z.object({ path: folderPath }).parse(req.query);
  res.json({ count: await countFilesIn(req.params.id, folder) });
});

router.post('/libraries/:id/excluded', async (req, res) => {
  const { path: folder } = z.object({ path: folderPath }).parse(req.body);
  res.status(201).json({ removed: await excludeFolder(req.params.id, folder) });
});

router.delete('/excluded/:id', async (req, res) => {
  // Le scan remet au catalogue ce que contient le dossier.
  startScan({ libraryId: await includeFolder(req.params.id) });
  res.status(204).end();
});

// ── Scans ────────────────────────────────────────────────────
router.post('/scan', async (req, res) => {
  const { libraryId, retryUnmatched } = z
    .object({ libraryId: z.string().uuid().optional(), retryUnmatched: z.boolean().optional() })
    .parse(req.body ?? {});
  if (!startScan({ libraryId, retryUnmatched })) throw conflict('Ce scan est déjà en cours ou en attente');
  res.status(202).json(getScanStatus());
});

router.post('/scan/stop', (_req, res) => {
  stopScan();
  res.status(202).json(getScanStatus());
});

router.get('/scan/status', (_req, res) => {
  res.json(getScanStatus());
});

// ── Explorateur de dossiers (choix du chemin d'une bibliothèque) ─
router.get('/fs/browse', async (req, res) => {
  const requested = typeof req.query.path === 'string' && req.query.path ? path.resolve(req.query.path) : null;

  // Sans chemin : les racines autorisées, ou celles du système.
  if (!requested) {
    let roots: string[] = env.MEDIA_ROOTS;
    if (roots.length === 0) {
      if (process.platform === 'win32') {
        const letters = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => `${l}:\\`);
        const exists = await Promise.all(letters.map((d) => fs.access(d).then(() => true, () => false)));
        roots = letters.filter((_, i) => exists[i]);
      } else {
        roots = ['/', os.homedir()];
      }
    }
    const body: BrowseResult = { path: null, parent: null, dirs: roots.map((r) => ({ name: r, path: r })) };
    return res.json(body);
  }

  if (!isAllowedMediaPath(requested)) throw forbidden('Chemin hors des dossiers autorisés');
  const entries = await fs.readdir(requested, { withFileTypes: true }).catch(() => {
    throw badRequest(`Impossible de lire ${requested}`);
  });
  const dirs = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('$') && e.name !== '@eaDir')
    .map((e) => ({ name: e.name, path: path.join(requested, e.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));

  const parentDir = path.dirname(requested);
  const parent = parentDir !== requested && isAllowedMediaPath(parentDir) ? parentDir : null;
  const body: BrowseResult = { path: requested, parent, dirs };
  res.json(body);
});

// ── Identification manuelle (TMDB) ───────────────────────────
router.get('/tmdb/search', async (req, res) => {
  if (!tmdbEnabled) throw badRequest('TMDB n’est pas configuré sur ce serveur');
  const { type, query, year } = z
    .object({
      type: z.enum(['movie', 'series']),
      query: z.string().trim().min(1).max(120),
      year: z.coerce.number().int().min(1880).max(2100).optional(),
    })
    .parse(req.query);
  const results = type === 'movie' ? await searchMovies(query, year) : await searchSeries(query, year);
  res.json({ results: results.slice(0, 12) });
});

const matchSchema = z.object({ tmdbId: z.number().int().positive() });

router.post('/movies/:id/match', async (req, res) => {
  const { tmdbId } = matchSchema.parse(req.body);
  if (!(await prisma.movie.findUnique({ where: { id: req.params.id } }))) throw notFound('Film introuvable');
  if (!(await matchMovie(req.params.id, tmdbId))) throw badRequest('Impossible de récupérer cette fiche TMDB');
  res.status(204).end();
});

router.post('/series/:id/match', async (req, res) => {
  const { tmdbId } = matchSchema.parse(req.body);
  if (!(await prisma.series.findUnique({ where: { id: req.params.id } }))) throw notFound('Série introuvable');
  if (!(await matchSeries(req.params.id, tmdbId))) throw badRequest('Impossible de récupérer cette fiche TMDB');
  res.status(204).end();
});

export default router;
