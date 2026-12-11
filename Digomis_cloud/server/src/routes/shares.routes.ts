// Liens de partage : gestion (connecté) et accès public (sans compte).
import { Router, type Request } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import type { PublicShare, ShareLink, SpaceId } from '@digomis-cloud/shared';
import { prisma } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, notFound } from '../utils/errors.js';
import { newShareToken } from '../utils/file-token.js';
import { assertSpace, normalizeVirtual, resolveInSpace } from '../utils/paths.js';
import { kindOf, statEntry } from '../services/storage.js';
import { sendZip } from '../services/media.js';
import { sendFileContent } from './raw.routes.js';
import type { ShareLink as ShareRow } from '../generated/prisma/client.js';

export const sharesRouter = Router();
export const publicRouter = Router();

/** Adresse publique du lien, sur la même machine que celle utilisée par le navigateur. */
const shareUrl = (req: Request, token: string) => `${req.protocol}://${req.get('host')}/s/${token}`;

function toDto(req: Request, s: ShareRow): ShareLink {
  return {
    id: s.id,
    token: s.token,
    url: shareUrl(req, s.token),
    space: s.space as SpaceId,
    path: s.path,
    name: path.posix.basename(s.path),
    isDir: s.isDir,
    expiresAt: s.expiresAt?.toISOString() ?? null,
    downloads: s.downloads,
    createdAt: s.createdAt.toISOString(),
  };
}

sharesRouter.get('/shares', requireAuth, async (req, res) => {
  const rows = await prisma.shareLink.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' } });
  res.json({ shares: rows.map((r) => toDto(req, r)) });
});

sharesRouter.post('/shares', requireAuth, async (req, res) => {
  const { space, path: p, expiresInDays } = z
    .object({ space: z.enum(['me', 'shared']), path: z.string().min(1), expiresInDays: z.number().int().min(1).max(365).nullable().default(7) })
    .parse(req.body);
  const { entry } = await statEntry(space, req.user!.id, p);
  const row = await prisma.shareLink.create({
    data: {
      token: newShareToken(),
      userId: req.user!.id,
      ownerName: req.user!.name || req.user!.email,
      space,
      path: entry.path,
      isDir: entry.isDir,
      expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * 24 * 3600 * 1000) : null,
    },
  });
  res.status(201).json({ share: toDto(req, row) });
});

sharesRouter.delete('/shares/:id', requireAuth, async (req, res) => {
  await prisma.shareLink.deleteMany({ where: { id: z.string().uuid().parse(req.params.id), userId: req.user!.id } });
  res.status(204).end();
});

// ── Accès public ─────────────────────────────────────────────
// Limite les essais de jetons au hasard.
publicRouter.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false }));

async function resolveShare(token: string) {
  const share = await prisma.shareLink.findUnique({ where: { token } });
  if (!share || (share.expiresAt && share.expiresAt < new Date())) throw notFound('Ce lien n’existe pas ou a expiré');
  const space = assertSpace(share.space);
  try {
    const { abs, entry } = await statEntry(space, share.userId, share.path);
    return { share, abs, entry };
  } catch {
    throw notFound('Le fichier partagé n’existe plus');
  }
}

publicRouter.get('/public/:token', async (req, res) => {
  const { share, abs, entry } = await resolveShare(req.params.token);
  let entries: PublicShare['entries'] = [];
  if (entry.isDir) {
    const names = (await fs.readdir(abs)).filter((n) => !n.startsWith('.digomis-upload-')).slice(0, 500);
    entries = (
      await Promise.all(
        names.map(async (n) => {
          const st = await fs.lstat(path.join(abs, n)).catch(() => null);
          return st && !st.isSymbolicLink() ? { name: n, isDir: st.isDirectory(), size: st.isDirectory() ? 0 : st.size } : null;
        }),
      )
    ).filter((e): e is NonNullable<typeof e> => e !== null);
  }
  const body: PublicShare = {
    name: entry.name,
    isDir: entry.isDir,
    size: entry.size,
    ...kindOf(entry.name, entry.isDir),
    ownerName: share.ownerName,
    expiresAt: share.expiresAt?.toISOString() ?? null,
    entries,
  };
  res.json(body);
});

// Fichier partagé : aperçu (?inline=1) ou téléchargement ; dossier : zip.
publicRouter.get('/public/:token/download', async (req, res) => {
  const { share, abs, entry } = await resolveShare(req.params.token);
  const inline = req.query.inline === '1';
  if (!inline) await prisma.shareLink.update({ where: { id: share.id }, data: { downloads: { increment: 1 } } });
  if (entry.isDir) return sendZip(res, `${entry.name}.zip`, [{ abs, name: entry.name, isDir: true }]);
  sendFileContent(res, abs, entry.name, !inline);
});

// Un fichier précis à l'intérieur d'un dossier partagé (premier niveau).
publicRouter.get('/public/:token/file/:name', async (req, res) => {
  const { share, entry } = await resolveShare(req.params.token);
  if (!entry.isDir) throw new HttpError(400, 'Ce lien ne partage pas un dossier');
  const childVirtual = normalizeVirtual(`${share.path}/${req.params.name}`);
  const abs = resolveInSpace(assertSpace(share.space), share.userId, childVirtual);
  const st = await fs.lstat(abs).catch(() => null);
  if (!st?.isFile()) throw notFound('Fichier introuvable');
  await prisma.shareLink.update({ where: { id: share.id }, data: { downloads: { increment: 1 } } });
  sendFileContent(res, abs, req.params.name, true);
});
