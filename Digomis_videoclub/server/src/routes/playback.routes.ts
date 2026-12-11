// Lecture : liens signés, flux vidéo (requêtes Range), sous-titres, progression.
import { Router, type Request } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import type { MediaKind, PlaybackInfo } from '@digomis-videoclub/shared';
import { prisma } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError, notFound } from '../utils/errors.js';
import { signStreamToken, verifyStreamToken } from '../utils/stream-token.js';
import { findSubtitleFiles, toWebVtt } from '../services/subtitles.js';
import { episodeCode } from '../services/serializers.js';

const router = Router();

const kindSchema = z.enum(['movie', 'episode']);

// Types MIME : le navigateur décide ensuite s'il sait lire le fichier.
const MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.ts': 'video/mp2t',
  '.m2ts': 'video/mp2t',
  '.wmv': 'video/x-ms-wmv',
  '.mpg': 'video/mpeg',
  '.mpeg': 'video/mpeg',
};

async function mediaFile(kind: MediaKind, id: string): Promise<string> {
  const row =
    kind === 'movie'
      ? await prisma.movie.findUnique({ where: { id }, select: { filePath: true } })
      : await prisma.episode.findUnique({ where: { id }, select: { filePath: true } });
  if (!row) throw notFound('Média introuvable');
  return row.filePath;
}

async function checkToken(req: Request<{ kind: string; id: string }>) {
  const token = typeof req.query.t === 'string' ? req.query.t : '';
  if (!(await verifyStreamToken(token, req.params.kind, req.params.id))) {
    throw new HttpError(401, 'Lien de lecture invalide ou expiré');
  }
}

// ── Informations de lecture (authentifié) ────────────────────
router.post('/playback/:kind/:id', requireAuth, async (req, res) => {
  const kind = kindSchema.parse(req.params.kind);
  const { id } = req.params;
  const userId = req.user!.id;
  const token = await signStreamToken(userId, kind, id);

  let info: Omit<PlaybackInfo, 'streamUrl' | 'subtitles'>;
  let filePath: string;

  if (kind === 'movie') {
    const movie = await prisma.movie.findUnique({ where: { id }, include: { progress: { where: { userId } } } });
    if (!movie) throw notFound('Film introuvable');
    filePath = movie.filePath;
    const p = movie.progress[0];
    info = {
      kind, id,
      title: movie.title,
      subtitle: movie.year ? String(movie.year) : null,
      startPosition: p && !p.completed ? p.position : 0,
      backdropPath: movie.backdropPath,
      backTo: `/movies/${movie.id}`,
      next: null,
    };
  } else {
    const ep = await prisma.episode.findUnique({
      where: { id },
      include: { series: true, progress: { where: { userId } } },
    });
    if (!ep) throw notFound('Épisode introuvable');
    filePath = ep.filePath;
    const nextEp = await prisma.episode.findFirst({
      where: {
        seriesId: ep.seriesId,
        OR: [
          { seasonNumber: ep.seasonNumber, episodeNumber: { gt: ep.episodeNumber } },
          { seasonNumber: { gt: ep.seasonNumber } },
        ],
      },
      orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }],
    });
    const p = ep.progress[0];
    info = {
      kind, id,
      title: ep.series.title,
      subtitle: `${episodeCode(ep)}${ep.title ? ` · ${ep.title}` : ''}`,
      startPosition: p && !p.completed ? p.position : 0,
      backdropPath: ep.stillPath ?? ep.series.backdropPath,
      backTo: `/series/${ep.seriesId}`,
      next: nextEp
        ? { kind: 'episode', id: nextEp.id, title: `${episodeCode(nextEp)}${nextEp.title ? ` · ${nextEp.title}` : ''}` }
        : null,
    };
  }

  const subs = await findSubtitleFiles(filePath);
  const q = `t=${encodeURIComponent(token)}`;
  const body: PlaybackInfo = {
    ...info,
    streamUrl: `/api/v1/stream/${kind}/${id}?${q}`,
    subtitles: subs.map(({ track }) => ({ ...track, url: `/api/v1/subtitles/${kind}/${id}/${track.index}?${q}` })),
  };
  res.json(body);
});

// ── Flux vidéo (lien signé, sans en-tête Authorization) ──────
router.get('/stream/:kind/:id', async (req, res) => {
  const kind = kindSchema.parse(req.params.kind);
  await checkToken(req);
  const filePath = await mediaFile(kind, req.params.id);
  try {
    await fs.access(filePath);
  } catch {
    throw notFound('Fichier vidéo absent du disque');
  }
  // sendFile gère nativement les requêtes Range (avance rapide, reprise).
  res.sendFile(filePath, {
    acceptRanges: true,
    dotfiles: 'allow',
    headers: {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'private, max-age=3600',
    },
  });
});

router.get('/subtitles/:kind/:id/:index', async (req, res) => {
  const kind = kindSchema.parse(req.params.kind);
  await checkToken(req);
  const subs = await findSubtitleFiles(await mediaFile(kind, req.params.id));
  const sub = subs[Number(req.params.index)];
  if (!sub) throw notFound('Sous-titre introuvable');
  res.type('text/vtt; charset=utf-8').send(await toWebVtt(sub.file));
});

// ── Progression ──────────────────────────────────────────────
const progressSchema = z.object({
  kind: kindSchema,
  id: z.string().uuid(),
  position: z.number().min(0),
  duration: z.number().min(0),
});

router.put('/progress', requireAuth, async (req, res) => {
  const { kind, id, position, duration } = progressSchema.parse(req.body);
  const userId = req.user!.id;
  // Au-delà de 92 % (générique de fin), on considère le média comme vu.
  const completed = duration > 0 && position / duration >= 0.92;
  const key = kind === 'movie' ? { movieId: id } : { episodeId: id };

  const existing = await prisma.watchProgress.findFirst({ where: { userId, ...key } });
  if (existing) {
    await prisma.watchProgress.update({ where: { id: existing.id }, data: { position, duration, completed } });
  } else {
    await prisma.watchProgress.create({ data: { userId, ...key, position, duration, completed } });
  }
  res.status(204).end();
});

// Marquer vu / non vu à la main.
router.post('/progress/:kind/:id/watched', requireAuth, async (req, res) => {
  const kind = kindSchema.parse(req.params.kind);
  const watched = z.object({ watched: z.boolean() }).parse(req.body).watched;
  const userId = req.user!.id;
  const key = kind === 'movie' ? { movieId: req.params.id } : { episodeId: req.params.id };
  await prisma.watchProgress.deleteMany({ where: { userId, ...key } });
  if (watched) {
    await prisma.watchProgress.create({ data: { userId, ...key, position: 0, duration: 0, completed: true } });
  }
  res.status(204).end();
});

export default router;
