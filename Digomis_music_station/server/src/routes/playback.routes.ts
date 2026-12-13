// Écoute : jeton d'écoute, flux audio (requêtes Range), pochettes.
import { Router } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { prisma } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, notFound } from '../utils/errors.js';
import { signStreamToken, verifyStreamToken } from '../utils/stream-token.js';
import { coversDir } from '../services/covers.js';

const router = Router();

const MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.alac': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.wma': 'audio/x-ms-wma',
  '.aiff': 'audio/aiff',
};

// Jeton d'écoute (12 h) pour la balise <audio>.
router.post('/stream-token', requireAuth, async (req, res) => {
  res.json({ token: await signStreamToken(req.user!.id), expiresIn: 12 * 3600 });
});

router.get('/stream/:trackId', async (req, res) => {
  const token = typeof req.query.t === 'string' ? req.query.t : '';
  if (!(await verifyStreamToken(token))) throw new HttpError(401, 'Jeton d’écoute invalide ou expiré');
  const track = await prisma.track.findUnique({ where: { id: req.params.trackId }, select: { filePath: true } });
  if (!track) throw notFound('Morceau introuvable');
  try {
    await fs.access(track.filePath);
  } catch {
    throw notFound('Fichier absent du disque');
  }
  res.sendFile(track.filePath, {
    acceptRanges: true,
    dotfiles: 'allow',
    headers: {
      'Content-Type': MIME[path.extname(track.filePath).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'private, max-age=86400',
    },
  });
});

// Pochettes (publiques, comme les affiches du Videoclub : utilisables dans <img>).
router.get('/covers/:albumId', async (req, res) => {
  const album = await prisma.album.findUnique({ where: { id: req.params.albumId }, select: { coverFile: true } });
  if (!album?.coverFile) throw notFound('Pas de pochette');
  // Affichée tout de suite depuis le cache, puis vérifiée : une pochette changée apparaît vite partout.
  res.sendFile(path.join(coversDir(), album.coverFile), {
    cacheControl: false,
    headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=604800' },
  });
});

export default router;
