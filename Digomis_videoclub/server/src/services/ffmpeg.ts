// ffmpeg / ffprobe : détection, analyse des fichiers, conversion à la volée,
// extraction des sous-titres intégrés.
import { spawn, type ChildProcess } from 'child_process';
import crypto from 'crypto';
import { existsSync } from 'fs';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { ProbeResult, ProbeStream } from './playback-plan.js';

// ── Outils disponibles ─────────────────────────────────────
export const tools = { ffmpeg: false, ffprobe: false, hw: 'none' as 'vaapi' | 'none' };

interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function run(cmd: string, args: string[], timeoutMs = 30_000): Promise<RunResult> {
  return new Promise((resolve) => {
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let child: ChildProcess;
    try {
      child = spawn(cmd, args, { windowsHide: true });
    } catch {
      return resolve({ code: -1, stdout: '', stderr: 'spawn' });
    }
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout?.on('data', (d: Buffer) => out.push(d));
    child.stderr?.on('data', (d: Buffer) => err.push(d));
    const done = (code: number | null) => {
      clearTimeout(timer);
      // Concaténation des octets AVANT décodage : un caractère accentué peut être coupé entre deux morceaux.
      resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') });
    };
    child.on('error', () => done(-1));
    child.on('close', (code) => done(code));
  });
}

/** Au démarrage : ffmpeg est-il là, et la puce graphique sait-elle encoder ? */
export async function detectTools(): Promise<void> {
  tools.ffmpeg = (await run(env.FFMPEG_PATH, ['-version'], 10_000)).code === 0;
  tools.ffprobe = (await run(env.FFPROBE_PATH, ['-version'], 10_000)).code === 0;
  tools.hw = 'none';

  if (tools.ffmpeg && env.TRANSCODE_HWACCEL !== 'none' && process.platform === 'linux' && existsSync(env.VAAPI_DEVICE)) {
    // Petit encodage d'essai : le pilote VAAPI est-il installé et utilisable ?
    const test = await run(
      env.FFMPEG_PATH,
      ['-hide_banner', '-v', 'error', '-init_hw_device', `vaapi=va:${env.VAAPI_DEVICE}`, '-filter_hw_device', 'va',
        '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25:duration=0.5',
        '-vf', 'format=nv12,hwupload', '-c:v', 'h264_vaapi', '-f', 'null', '-'],
      20_000,
    );
    if (test.code === 0) tools.hw = 'vaapi';
    else if (env.TRANSCODE_HWACCEL === 'vaapi') logger.warn({ err: test.stderr.trim() }, 'VAAPI indisponible : conversion par le processeur');
  }

  if (!tools.ffmpeg || !tools.ffprobe) {
    logger.warn('ffmpeg/ffprobe introuvables : lecture directe uniquement (installer le paquet « ffmpeg »)');
  } else {
    logger.info({ hw: tools.hw === 'vaapi' ? 'VAAPI (puce graphique)' : 'processeur' }, 'Conversion vidéo disponible');
  }
}

export const transcodingAvailable = () => tools.ffmpeg && tools.ffprobe;

// ── Analyse (ffprobe), mise en cache tant que le fichier ne change pas ──
const probeCache = new Map<string, { key: string; result: ProbeResult }>();
const PROBE_CACHE_MAX = 500;

interface RawStream {
  index: number;
  codec_type?: string;
  codec_name?: string;
  pix_fmt?: string;
  width?: number;
  height?: number;
  channels?: number;
  disposition?: { default?: number; forced?: number; attached_pic?: number };
  tags?: Record<string, string>;
}

function stream(s: RawStream): ProbeStream {
  const tags = Object.fromEntries(Object.entries(s.tags ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    index: s.index,
    codec: s.codec_name ?? 'unknown',
    lang: tags.language ?? '',
    title: tags.title ?? '',
    default: s.disposition?.default === 1,
    forced: s.disposition?.forced === 1 || /forced|forcé/i.test(tags.title ?? ''),
  };
}

export async function probe(file: string): Promise<ProbeResult | null> {
  if (!tools.ffprobe) return null;
  const st = await fs.stat(file).catch(() => null);
  if (!st) return null;
  const key = `${st.size}:${st.mtimeMs}`;
  const hit = probeCache.get(file);
  if (hit?.key === key) return hit.result;

  const r = await run(env.FFPROBE_PATH, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  if (r.code !== 0) {
    logger.warn({ file, err: r.stderr.trim() }, 'ffprobe a échoué');
    return null;
  }
  const data = JSON.parse(r.stdout) as { format?: { format_name?: string; duration?: string; start_time?: string }; streams?: RawStream[] };
  const streams = data.streams ?? [];
  const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const duration = Number(data.format?.duration);
  const result: ProbeResult = {
    formatName: data.format?.format_name ?? '',
    duration: Number.isFinite(duration) && duration > 0 ? duration : null,
    startTime: Number(data.format?.start_time) || 0,
    video: v
      ? { index: v.index, codec: v.codec_name ?? 'unknown', pixFmt: v.pix_fmt ?? '', width: v.width ?? 0, height: v.height ?? 0 }
      : null,
    audio: streams.filter((s) => s.codec_type === 'audio').map((s) => ({ ...stream(s), channels: s.channels ?? 2 })),
    subs: streams.filter((s) => s.codec_type === 'subtitle').map(stream),
  };
  if (probeCache.size >= PROBE_CACHE_MAX) probeCache.delete(probeCache.keys().next().value!);
  probeCache.set(file, { key, result });
  return result;
}

/**
 * Image clé à partir de laquelle démarrer pour `at` secondes. En remux l'image
 * est recopiée : le flux ne peut commencer que sur une image clé, et le lecteur
 * doit connaître ce point exact pour afficher le bon temps et caler les sous-titres.
 */
export async function keyframeBefore(file: string, p: ProbeResult, at: number): Promise<number> {
  if (!p.video || at <= 0) return Math.max(0, at);
  const target = at + p.startTime;
  const r = await run(
    env.FFPROBE_PATH,
    ['-v', 'error', '-select_streams', `${p.video.index}`, '-read_intervals', `${target.toFixed(3)}%+#1`,
      '-show_entries', 'packet=pts_time,dts_time,flags', '-of', 'csv=p=0', file],
    15_000,
  );
  for (const line of r.stdout.split(/\r?\n/)) {
    const [pts, dts, flags] = line.split(',');
    const t = Number(pts !== 'N/A' ? pts : dts);
    if (flags?.startsWith('K') && Number.isFinite(t)) {
      const rel = t - p.startTime;
      // Garde-fou : un démultiplexeur qui saute trop loin ne doit pas casser la lecture.
      if (rel <= at + 0.5 && rel >= at - 60) return Math.max(0, rel);
    }
  }
  return Math.max(0, at);
}

// ── Conversions en cours ───────────────────────────────────
const jobs = new Map<ChildProcess, { userId: string }>();

// Les processus déjà tués mais pas encore terminés ne comptent plus.
export const activeJobs = () => [...jobs.keys()].filter((c) => !c.killed).length;

/** Arrête les conversions d'un utilisateur (il vient de sauter ailleurs). */
export function stopUserJobs(userId: string) {
  for (const [child, job] of jobs) if (job.userId === userId) child.kill('SIGKILL');
}

export function startFfmpeg(args: string[], userId: string): ChildProcess {
  const child = spawn(env.FFMPEG_PATH, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  jobs.set(child, { userId });
  const forget = () => jobs.delete(child);
  child.on('close', forget);
  child.on('error', forget);
  return child;
}

export function stopAllJobs() {
  for (const child of jobs.keys()) child.kill('SIGKILL');
}

// ── Sous-titres intégrés → WebVTT (mis en cache sur disque) ──
const extracting = new Map<string, Promise<string>>();

export async function extractSubtitle(file: string, streamIndex: number): Promise<string> {
  const st = await fs.stat(file);
  const hash = crypto.createHash('sha1').update(`${file}|${st.size}|${st.mtimeMs}|${streamIndex}`).digest('hex');
  const dir = path.join(env.DATA_DIR, 'subtitles');
  const cached = path.join(dir, `${hash}.vtt`);
  try {
    return await fs.readFile(cached, 'utf8');
  } catch {
    /* pas encore extrait */
  }
  let job = extracting.get(hash);
  if (!job) {
    job = (async () => {
      await fs.mkdir(dir, { recursive: true });
      // Lit tout le fichier (les sous-titres sont répartis dedans) : quelques secondes à une minute.
      const r = await run(env.FFMPEG_PATH, ['-hide_banner', '-nostdin', '-v', 'error', '-i', file, '-map', `0:${streamIndex}`, '-f', 'webvtt', 'pipe:1'], 300_000);
      if (r.code !== 0) throw new Error(r.stderr.trim() || 'extraction impossible');
      await fs.writeFile(cached, r.stdout);
      return r.stdout;
    })().finally(() => extracting.delete(hash));
    extracting.set(hash, job);
  }
  return job;
}
