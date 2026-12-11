// Fichiers de l'utilisateur connecté (en-tête Authorization).
import { Router } from 'express';
import { z } from 'zod';
import type { FolderListing, SearchHit, SpaceId, StorageInfo } from '@digomis-cloud/shared';
import { env } from '../config/env.js';
import { HttpError } from '../utils/errors.js';
import { assertSpace, normalizeVirtual } from '../utils/paths.js';
import { signFileToken } from '../utils/file-token.js';
import {
  createFolder,
  diskInfo,
  invalidateUsage,
  listFolder,
  rename,
  saveUpload,
  search,
  spaceUsage,
  transfer,
  trashItems,
} from '../services/storage.js';

const router = Router();
const spaceSchema = z.enum(['me', 'shared']);

router.get('/storage', async (req, res) => {
  const userId = req.user!.id;
  const [me, shared, disk] = await Promise.all([spaceUsage('me', userId), spaceUsage('shared', userId), diskInfo()]);
  const body: StorageInfo = {
    spaces: [
      { id: 'me', name: 'Mes fichiers', usedBytes: me },
      { id: 'shared', name: 'Partagé', usedBytes: shared },
    ],
    disk,
  };
  res.json(body);
});

// Jeton pour les URL de téléchargement, d'aperçu et de miniatures.
router.post('/file-token', async (req, res) => {
  res.json({ token: await signFileToken(req.user!.id), expiresIn: 12 * 3600 });
});

router.get('/files/:space', async (req, res) => {
  const space = assertSpace(req.params.space);
  const path = normalizeVirtual(req.query.path);
  const body: FolderListing = { space, path, entries: await listFolder(space, req.user!.id, path) };
  res.json(body);
});

router.post('/files/:space/folder', async (req, res) => {
  const space = assertSpace(req.params.space);
  const { path, name } = z.object({ path: z.string().default('/'), name: z.string().trim().min(1, 'Nom requis') }).parse(req.body);
  res.status(201).json({ entry: await createFolder(space, req.user!.id, path, name) });
});

// Envoi d'un fichier : corps brut (application/octet-stream), un fichier par requête.
//   PUT /files/me/upload?path=/Photos&name=Vacances/plage.jpg&conflict=rename
router.put('/files/:space/upload', async (req, res) => {
  const space = assertSpace(req.params.space);
  const q = z
    .object({ path: z.string().default('/'), name: z.string().min(1, 'Nom requis'), conflict: z.enum(['rename', 'replace']).default('rename') })
    .parse(req.query);
  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  const declared = Number(req.headers['content-length'] ?? 0);
  if (maxBytes > 0 && declared > maxBytes) throw new HttpError(413, `Fichier trop volumineux (maximum ${env.MAX_UPLOAD_MB} Mo)`);
  const entry = await saveUpload({ space, userId: req.user!.id, dir: q.path, relativePath: q.name, body: req, conflict: q.conflict, maxBytes });
  invalidateUsage();
  res.status(201).json({ entry });
});

router.patch('/files/:space/rename', async (req, res) => {
  const space = assertSpace(req.params.space);
  const { path, name } = z.object({ path: z.string(), name: z.string().trim().min(1, 'Nom requis') }).parse(req.body);
  res.json({ entry: await rename(space, req.user!.id, path, name) });
});

const itemSchema = z.object({ space: spaceSchema, path: z.string().min(1) });

router.post('/files/transfer', async (req, res) => {
  const { items, destSpace, destPath, copy } = z
    .object({ items: z.array(itemSchema).min(1).max(1000), destSpace: spaceSchema, destPath: z.string(), copy: z.boolean().default(false) })
    .parse(req.body);
  const entries = await transfer({ userId: req.user!.id, items: items as { space: SpaceId; path: string }[], destSpace, destPath, copy });
  invalidateUsage();
  res.json({ entries });
});

router.post('/files/:space/delete', async (req, res) => {
  const space = assertSpace(req.params.space);
  const { paths } = z.object({ paths: z.array(z.string().min(1)).min(1).max(1000) }).parse(req.body);
  const count = await trashItems(space, req.user!.id, paths);
  invalidateUsage();
  res.json({ count });
});

router.get('/search', async (req, res) => {
  const { q } = z.object({ q: z.string().trim().min(1).max(100) }).parse(req.query);
  const userId = req.user!.id;
  const [me, shared] = await Promise.all([search('me', userId, q), search('shared', userId, q)]);
  const hits: SearchHit[] = [...me.map((e) => ({ ...e, space: 'me' as const })), ...shared.map((e) => ({ ...e, space: 'shared' as const }))];
  res.json({ hits });
});

export default router;
