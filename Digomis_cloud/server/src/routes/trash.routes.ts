// Corbeille de l'utilisateur.
import { Router } from 'express';
import { z } from 'zod';
import type { SpaceId, TrashItem } from '@digomis-cloud/shared';
import { prisma } from '../config/db.js';
import { deleteForever, invalidateUsage, restoreItem } from '../services/storage.js';

const router = Router();

router.get('/trash', async (req, res) => {
  const rows = await prisma.trashItem.findMany({ where: { userId: req.user!.id }, orderBy: { deletedAt: 'desc' } });
  const items: TrashItem[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    space: r.space as SpaceId,
    originalPath: r.originalPath,
    isDir: r.isDir,
    size: Number(r.size),
    deletedAt: r.deletedAt.toISOString(),
  }));
  res.json({ items });
});

router.post('/trash/:id/restore', async (req, res) => {
  const entry = await restoreItem(req.user!.id, z.string().uuid().parse(req.params.id));
  invalidateUsage();
  res.json({ entry });
});

router.post('/trash/delete', async (req, res) => {
  const { ids } = z.object({ ids: z.array(z.string().uuid()).optional() }).parse(req.body ?? {});
  res.json({ count: await deleteForever(req.user!.id, ids) });
});

export default router;
