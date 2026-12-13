// Administration : bibliothèques musicales, scans, explorateur de dossiers.
import { Router } from 'express';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { z } from 'zod';
import type { BrowseResult, Library } from '@digomis-music/shared';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { isAllowedMediaPath } from '../utils/paths.js';
import { forgetLibrary, getScanStatus, startScan, stopScan } from '../services/scanner.js';

const router = Router();

async function assertDirectory(p: string) {
  if (!path.isAbsolute(p)) throw badRequest('Le chemin doit être absolu (ex. /mnt/media/Musique)');
  if (!isAllowedMediaPath(p)) throw forbidden(`Chemin hors des dossiers autorisés (MEDIA_ROOTS : ${env.MEDIA_ROOTS.join(', ')})`);
  const stat = await fs.stat(p).catch(() => null);
  if (!stat?.isDirectory()) throw badRequest(`Dossier introuvable : ${p}`);
}

router.get('/libraries', async (_req, res) => {
  const libs = await prisma.library.findMany({ orderBy: { createdAt: 'asc' }, include: { _count: { select: { tracks: true, ignored: true } } } });
  const body: Library[] = libs.map((l) => ({
    id: l.id,
    name: l.name,
    path: l.path,
    createdAt: l.createdAt.toISOString(),
    lastScanAt: l.lastScanAt?.toISOString() ?? null,
    trackCount: l._count.tracks,
    ignoredCount: l._count.ignored,
  }));
  res.json({ libraries: body });
});

const librarySchema = z.object({
  name: z.string().trim().min(1, 'Nom requis').max(80),
  path: z.string().trim().min(1, 'Chemin requis'),
});

router.post('/libraries', async (req, res) => {
  const data = librarySchema.parse(req.body);
  const resolved = path.resolve(data.path);
  await assertDirectory(resolved);
  if (await prisma.library.findFirst({ where: { path: resolved } })) throw conflict('Ce dossier est déjà une bibliothèque');
  const lib = await prisma.library.create({ data: { name: data.name, path: resolved } });
  startScan({ libraryId: lib.id });
  res.status(201).json({ library: lib });
});

router.patch('/libraries/:id', async (req, res) => {
  const data = librarySchema.partial().parse(req.body);
  if (data.path) {
    data.path = path.resolve(data.path);
    await assertDirectory(data.path);
  }
  const lib = await prisma.library.update({ where: { id: req.params.id }, data }).catch(() => null);
  if (!lib) throw notFound('Bibliothèque introuvable');
  res.json({ library: lib });
});

router.delete('/libraries/:id', async (req, res) => {
  // Supprime l'index uniquement : les fichiers du NAS ne sont jamais touchés.
  await prisma.library.delete({ where: { id: req.params.id } }).catch(() => {
    throw notFound('Bibliothèque introuvable');
  });
  forgetLibrary(req.params.id);
  startScan({ cleanupOnly: true }); // nettoie albums et artistes orphelins
  res.status(204).end();
});

router.post('/scan', async (req, res) => {
  const { libraryId } = z.object({ libraryId: z.string().uuid().optional() }).parse(req.body ?? {});
  if (!startScan({ libraryId })) throw conflict('Ce scan est déjà en cours ou en attente');
  res.status(202).json(getScanStatus());
});

router.post('/scan/stop', (_req, res) => {
  stopScan();
  res.status(202).json(getScanStatus());
});

router.get('/scan/status', (_req, res) => {
  res.json(getScanStatus());
});

router.get('/fs/browse', async (req, res) => {
  const requested = typeof req.query.path === 'string' && req.query.path ? path.resolve(req.query.path) : null;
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

export default router;
