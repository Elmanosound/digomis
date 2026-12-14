// Lecture : liens signés, flux vidéo (direct avec requêtes Range, ou converti
// par ffmpeg), sous-titres, progression.
import { Router, type Request } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import type { MediaKind, PlaybackInfo, PlaybackSubtitle } from '@digomis-videoclub/shared';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { requireAuth, viaSeries, visibleTo } from '../middleware/auth.js';
import { HttpError, notFound } from '../utils/errors.js';
import { signStreamToken, verifyStreamToken } from '../utils/stream-token.js';
import { findSubtitleFiles, langLabel, shiftVtt, shortLang, toWebVtt } from '../services/subtitles.js';
import { episodeCode } from '../services/serializers.js';
import {
  activeJobs, extractSubtitle, keyframeBefore, probe, startFfmpeg, stopUserJobs, tools, transcodingAvailable,
} from '../services/ffmpeg.js';
import { TEXT_SUB_CODECS, audioTracks, decidePlan, ffmpegArgs, type Plan, type ProbeResult } from '../services/playback-plan.js';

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

async function checkToken(req: Request<{ kind: string; id: string }>): Promise<string> {
  const token = typeof req.query.t === 'string' ? req.query.t : '';
  const userId = await verifyStreamToken(token, req.params.kind, req.params.id);
  if (!userId) throw new HttpError(401, 'Lien de lecture invalide ou expiré');
  return userId;
}

const capsSchema = z
  .object({ hevc: z.boolean(), av1: z.boolean(), ac3: z.boolean(), eac3: z.boolean(), mkv: z.boolean() })
  .partial();
const playbackRequestSchema = z
  .object({
    caps: capsSchema.optional(),
    audio: z.number().int().min(0).nullable().optional(),
    burn: z.number().int().min(0).nullable().optional(),
    force: z.literal('transcode').optional(),
  })
  .optional();

function subtitleLabel(lang: string, title: string, forced: boolean, n: number): string {
  const base = title || langLabel(lang) || `Piste ${n}`;
  return forced && !/forc/i.test(base) ? `${base} (forcés)` : base;
}

// ── Informations de lecture (authentifié) ────────────────────
router.post('/playback/:kind/:id', requireAuth, async (req, res) => {
  const kind = kindSchema.parse(req.params.kind);
  const { id } = req.params;
  const userId = req.user!.id;

  let info: Pick<PlaybackInfo, 'kind' | 'id' | 'title' | 'subtitle' | 'startPosition' | 'backdropPath' | 'backTo' | 'next'>;
  let filePath: string;

  if (kind === 'movie') {
    const movie = await prisma.movie.findFirst({ where: { id, ...visibleTo(req.user!) }, include: { progress: { where: { userId } } } });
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
    const ep = await prisma.episode.findFirst({
      where: { id, ...viaSeries(req.user!) },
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

  const reqBody = playbackRequestSchema.parse(req.body ?? undefined) ?? {};
  // Le lien de lecture n'est donné qu'une fois le droit de voir vérifié ci-dessus.
  const token = await signStreamToken(userId, kind, id);
  const q = `t=${encodeURIComponent(token)}`;
  const canConvert = transcodingAvailable();
  const p = canConvert ? await probe(filePath) : null;

  const subtitles: PlaybackSubtitle[] = (await findSubtitleFiles(filePath)).map(({ track }) => ({
    id: `x${track.index}`,
    label: track.label,
    lang: track.lang,
    type: 'text',
    url: `/api/v1/subtitles/${kind}/${id}/x${track.index}?${q}`,
    forced: /forc/i.test(track.label),
  }));
  p?.subs.forEach((sub, n) => {
    const text = TEXT_SUB_CODECS.has(sub.codec);
    subtitles.push({
      id: `${text ? 'e' : 'i'}${sub.index}`,
      label: subtitleLabel(sub.lang, sub.title, sub.forced, n + 1),
      lang: shortLang(sub.lang),
      type: text ? 'text' : 'image',
      url: text ? `/api/v1/subtitles/${kind}/${id}/e${sub.index}?${q}` : null,
      forced: sub.forced,
    });
  });

  let plan: Plan = { mode: 'direct', audio: null, burn: null, audioCopy: false, reasons: [] };
  if (p) plan = decidePlan(p, filePath, { caps: reqBody.caps ?? {}, audio: reqBody.audio, burn: reqBody.burn, force: reqBody.force });

  let streamUrl = `/api/v1/stream/${kind}/${id}?${q}`;
  if (plan.mode !== 'direct') {
    const params = new URLSearchParams({ t: token, mode: plan.mode });
    if (plan.audio != null) params.set('audio', String(plan.audio));
    if (plan.burn != null) params.set('burn', String(plan.burn));
    streamUrl = `/api/v1/transcode/${kind}/${id}?${params}`;
  }

  const body: PlaybackInfo = {
    ...info,
    mode: plan.mode,
    reasons: plan.reasons,
    streamUrl,
    seekUrl: plan.mode === 'remux' ? `/api/v1/seek/${kind}/${id}?${q}` : null,
    duration: p?.duration ?? null,
    audioTracks: p ? audioTracks(p) : [],
    audio: plan.audio,
    burn: plan.burn,
    transcodingAvailable: canConvert,
    subtitles: subtitles.filter((s) => s.type === 'text' || canConvert),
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

// :sid = x<n> (fichier à côté de la vidéo) ou e<n> (piste texte intégrée).
// ?offset=<s> décale les répliques pour un flux converti qui ne démarre pas à 0.
router.get('/subtitles/:kind/:id/:sid', async (req, res) => {
  const kind = kindSchema.parse(req.params.kind);
  await checkToken(req);
  const file = await mediaFile(kind, req.params.id);
  const m = /^([xe])(\d+)$/.exec(req.params.sid);
  if (!m) throw notFound('Sous-titre introuvable');
  const n = Number(m[2]);
  let vtt: string;
  if (m[1] === 'x') {
    const sub = (await findSubtitleFiles(file))[n];
    if (!sub) throw notFound('Sous-titre introuvable');
    vtt = await toWebVtt(sub.file);
  } else {
    const p = await probe(file);
    const sub = p?.subs.find((s) => s.index === n);
    if (!sub || !TEXT_SUB_CODECS.has(sub.codec)) throw notFound('Sous-titre introuvable');
    try {
      vtt = await extractSubtitle(file, n);
    } catch (err) {
      logger.warn({ err, file, stream: n }, 'Extraction de sous-titres impossible');
      throw new HttpError(500, 'Extraction des sous-titres impossible');
    }
  }
  const offset = Math.max(0, Number(req.query.offset) || 0);
  res.type('text/vtt; charset=utf-8').set('Cache-Control', 'private, max-age=3600').send(shiftVtt(vtt, offset));
});

// ── Flux converti par ffmpeg ─────────────────────────────────
async function probeOrFail(file: string): Promise<ProbeResult> {
  if (!transcodingAvailable()) throw new HttpError(503, 'Conversion indisponible : ffmpeg n’est pas installé sur le serveur');
  const p = await probe(file);
  if (!p) throw new HttpError(500, 'Fichier illisible par ffprobe');
  return p;
}

// Point de départ exact (image clé) pour un saut en mode remux.
router.get('/seek/:kind/:id', async (req, res) => {
  const kind = kindSchema.parse(req.params.kind);
  await checkToken(req);
  const file = await mediaFile(kind, req.params.id);
  const p = await probeOrFail(file);
  const at = Math.max(0, Number(req.query.at) || 0);
  res.json({ start: await keyframeBefore(file, p, at) });
});

const transcodeQuery = z.object({
  mode: z.enum(['remux', 'transcode']),
  audio: z.coerce.number().int().min(0).optional(),
  burn: z.coerce.number().int().min(0).optional(),
  start: z.coerce.number().min(0).optional(),
});

router.get('/transcode/:kind/:id', async (req, res) => {
  const kind = kindSchema.parse(req.params.kind);
  const userId = await checkToken(req);
  const q = transcodeQuery.parse(req.query);
  const file = await mediaFile(kind, req.params.id);
  try {
    await fs.access(file);
  } catch {
    throw notFound('Fichier vidéo absent du disque');
  }
  const p = await probeOrFail(file);

  // Les paramètres viennent de l'URL : on vérifie qu'ils correspondent bien au fichier.
  const audio = q.audio != null && p.audio.some((a) => a.index === q.audio) ? q.audio : (p.audio[0]?.index ?? null);
  const burn = q.mode === 'transcode' && q.burn != null && p.subs.some((s) => s.index === q.burn) ? q.burn : null;
  const codec = p.audio.find((a) => a.index === audio)?.codec ?? '';
  const plan: Plan = { mode: q.mode, audio, burn, audioCopy: codec === 'aac' || codec === 'mp3', reasons: [] };
  const start = Math.min(q.start ?? 0, Math.max(0, (p.duration ?? Infinity) - 1));

  if (activeJobs() >= env.TRANSCODE_MAX_JOBS) {
    // Ses propres conversions passent en premier à la trappe (onglet resté ouvert…).
    stopUserJobs(userId);
    if (activeJobs() >= env.TRANSCODE_MAX_JOBS) {
      throw new HttpError(503, 'Trop de vidéos converties en même temps : réessayez dans un instant');
    }
  }

  const launch = (hw: 'vaapi' | 'none') => {
    const args = ffmpegArgs({
      file, probe: p, plan, start, hw,
      vaapiDevice: env.VAAPI_DEVICE, preset: env.TRANSCODE_PRESET, maxHeight: env.TRANSCODE_MAX_HEIGHT,
    });
    const child = startFfmpeg(args, userId);
    let started = false;
    let stderr = '';
    child.stderr!.on('data', (d: Buffer) => {
      stderr = (stderr + d.toString()).slice(-2000);
    });
    child.stdout!.once('data', (chunk: Buffer) => {
      started = true;
      res.status(200).set({ 'Content-Type': 'video/mp4', 'Cache-Control': 'no-store', 'Accept-Ranges': 'none' });
      res.write(chunk);
      child.stdout!.pipe(res);
    });
    child.on('close', (code) => {
      if (started) {
        if (!res.writableEnded) res.end();
        if (code && code !== 255 && !res.destroyed) logger.warn({ file, code, err: stderr.trim() }, 'Conversion interrompue');
        return;
      }
      if (res.destroyed) return;
      if (hw === 'vaapi') {
        // La puce graphique ne sait pas décoder ce fichier : on recommence au processeur.
        logger.warn({ file, err: stderr.trim() }, 'VAAPI a échoué, conversion par le processeur');
        current = launch('none');
        return;
      }
      logger.error({ file, code, args: args.join(' '), err: stderr.trim() }, 'Conversion impossible');
      if (!res.headersSent) res.status(500).json({ message: 'Conversion de la vidéo impossible' });
    });
    return child;
  };

  let current = launch(plan.mode === 'transcode' ? tools.hw : 'none');
  // Le lecteur a fermé la connexion (saut, autre piste, page quittée) : on arrête ffmpeg.
  res.on('close', () => {
    if (current.exitCode === null) current.kill('SIGKILL');
  });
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
  if (completed && kind === 'movie') await leaveList(userId, id);
  res.status(204).end();
});

/** Un film vu quitte « Ma liste » (les films à voir). */
const leaveList = (userId: string, movieId: string) => prisma.listEntry.deleteMany({ where: { userId, movieId } });

// Marquer vu / non vu à la main.
router.post('/progress/:kind/:id/watched', requireAuth, async (req, res) => {
  const kind = kindSchema.parse(req.params.kind);
  const watched = z.object({ watched: z.boolean() }).parse(req.body).watched;
  const userId = req.user!.id;
  const key = kind === 'movie' ? { movieId: req.params.id } : { episodeId: req.params.id };
  await prisma.watchProgress.deleteMany({ where: { userId, ...key } });
  if (watched) {
    await prisma.watchProgress.create({ data: { userId, ...key, position: 0, duration: 0, completed: true } });
    if (kind === 'movie') await leaveList(userId, req.params.id);
  }
  res.status(204).end();
});

export default router;
