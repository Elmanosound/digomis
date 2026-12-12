// Choix du mode de lecture et commande ffmpeg — fonctions pures (testées).
import path from 'path';
import type { AudioTrackInfo, ClientCaps, PlaybackMode } from '@digomis-videoclub/shared';
import { langLabel } from './subtitles.js';

export interface ProbeStream {
  index: number;
  codec: string;
  lang: string;
  title: string;
  default: boolean;
  forced: boolean;
}

export interface ProbeResult {
  formatName: string;
  /** Secondes. */
  duration: number | null;
  /** Décalage du premier horodatage (fichiers .ts surtout). */
  startTime: number;
  video: { index: number; codec: string; pixFmt: string; width: number; height: number } | null;
  audio: (ProbeStream & { channels: number })[];
  subs: ProbeStream[];
}

// Codecs de sous-titres convertibles en WebVTT (les autres sont des images).
export const TEXT_SUB_CODECS = new Set(['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'mov_text', 'text']);
// Codecs audio lus par tous les navigateurs.
const AUDIO_OK = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac']);
// Codecs audio qu'on recopie tels quels dans le MP4 converti.
const AUDIO_COPY = new Set(['aac', 'mp3']);

const CODEC_NAMES: Record<string, string> = {
  h264: 'H.264', hevc: 'HEVC', av1: 'AV1', vp9: 'VP9', vp8: 'VP8', mpeg4: 'MPEG-4', msmpeg4v3: 'DivX',
  mpeg2video: 'MPEG-2', vc1: 'VC-1', wmv3: 'WMV', aac: 'AAC', ac3: 'AC3', eac3: 'E-AC3', dts: 'DTS',
  truehd: 'TrueHD', mp3: 'MP3', mp2: 'MP2', opus: 'Opus', vorbis: 'Vorbis', flac: 'FLAC', pcm_s16le: 'PCM',
};
export const codecName = (c: string) => CODEC_NAMES[c] ?? c.toUpperCase();

const is10bit = (pixFmt: string) => /p1[0-6]/.test(pixFmt);

export function videoSupported(v: NonNullable<ProbeResult['video']>, caps: ClientCaps): boolean {
  switch (v.codec) {
    case 'h264':
      // Le H.264 10 bits (Hi10P) n'est lu par aucun navigateur.
      return !is10bit(v.pixFmt) && !/444|422/.test(v.pixFmt);
    case 'vp8':
    case 'vp9':
      return true;
    case 'av1':
      return Boolean(caps.av1);
    case 'hevc':
      return Boolean(caps.hevc);
    default:
      return false;
  }
}

export function audioSupported(codec: string, caps: ClientCaps): boolean {
  if (AUDIO_OK.has(codec)) return true;
  if (codec === 'ac3') return Boolean(caps.ac3);
  if (codec === 'eac3') return Boolean(caps.eac3);
  return false;
}

export function containerSupported(formatName: string, filePath: string, caps: ClientCaps): boolean {
  const ext = path.extname(filePath).toLowerCase();
  if (formatName.includes('mp4') || formatName.includes('mov')) return true;
  if (formatName.includes('matroska') || formatName.includes('webm')) return ext === '.webm' || Boolean(caps.mkv);
  if (formatName === 'ogg') return true;
  return false;
}

export function audioTracks(probe: ProbeResult): AudioTrackInfo[] {
  return probe.audio.map((a, i) => {
    const ch = a.channels >= 6 ? `${a.channels - 1}.1` : a.channels === 2 ? 'stéréo' : a.channels === 1 ? 'mono' : `${a.channels} canaux`;
    const name = a.title || langLabel(a.lang) || `Piste ${i + 1}`;
    return { index: a.index, label: `${name} (${codecName(a.codec)} ${ch})`, lang: a.lang, codec: a.codec, channels: a.channels, default: a.default };
  });
}

/** Piste que le navigateur joue d'office en lecture directe. */
export function defaultAudio(probe: ProbeResult): number | null {
  return (probe.audio.find((a) => a.default) ?? probe.audio[0])?.index ?? null;
}

export interface Plan {
  mode: PlaybackMode;
  audio: number | null;
  burn: number | null;
  /** Recopier le son tel quel (sinon : AAC stéréo). */
  audioCopy: boolean;
  reasons: string[];
}

export function decidePlan(
  probe: ProbeResult,
  filePath: string,
  opts: { caps: ClientCaps; audio?: number | null; burn?: number | null; force?: 'transcode' },
): Plan {
  const { caps } = opts;
  const audio =
    opts.audio != null && probe.audio.some((a) => a.index === opts.audio) ? opts.audio : defaultAudio(probe);
  const burn = opts.burn != null && probe.subs.some((s) => s.index === opts.burn) ? opts.burn : null;
  const a = probe.audio.find((x) => x.index === audio) ?? null;
  const v = probe.video;

  const reasons: string[] = [];
  const videoOk = !v || videoSupported(v, caps);
  const audioOk = !a || audioSupported(a.codec, caps);
  const containerOk = containerSupported(probe.formatName, filePath, caps);
  const audioIsDefault = audio === defaultAudio(probe);

  if (v && !videoOk) reasons.push(`Image ${codecName(v.codec)}${is10bit(v.pixFmt) ? ' 10 bits' : ''} convertie en H.264`);
  if (burn != null) reasons.push('Sous-titres incrustés dans l’image');
  if (a && !audioOk) reasons.push(`Son ${codecName(a.codec)} converti en AAC`);
  if (!containerOk) reasons.push(`Format ${path.extname(filePath).slice(1).toUpperCase() || probe.formatName} adapté au navigateur`);
  if (!audioIsDefault && audioOk) reasons.push('Autre piste audio choisie');
  if (opts.force === 'transcode' && videoOk && burn == null) reasons.push('Lecture directe impossible : conversion complète');

  const audioCopy = Boolean(a && AUDIO_COPY.has(a.codec));
  if (!v) return { mode: videoOk && audioOk && containerOk && audioIsDefault ? 'direct' : 'remux', audio, burn: null, audioCopy, reasons };
  if (!videoOk || burn != null || opts.force === 'transcode') return { mode: 'transcode', audio, burn, audioCopy, reasons };
  if (!audioOk || !containerOk || !audioIsDefault) return { mode: 'remux', audio, burn, audioCopy, reasons };
  return { mode: 'direct', audio, burn, audioCopy, reasons: [] };
}

/** Taille de sortie : hauteur limitée, largeur paire, proportions gardées. */
export function outputSize(width: number, height: number, maxHeight: number): { w: number; h: number } {
  if (!width || !height) return { w: 0, h: 0 };
  const h = Math.min(maxHeight, height) & ~1;
  const w = Math.round((width * h) / height / 2) * 2;
  return { w, h };
}

export interface FfmpegOptions {
  file: string;
  probe: ProbeResult;
  plan: Plan;
  start: number;
  hw: 'vaapi' | 'none';
  vaapiDevice: string;
  preset: string;
  maxHeight: number;
}

/** Arguments ffmpeg produisant un MP4 fragmenté lisible en flux continu. */
export function ffmpegArgs(o: FfmpegOptions): string[] {
  const { probe, plan } = o;
  const v = probe.video;
  const args = ['-hide_banner', '-nostdin', '-v', 'error'];
  // Avec -ss avant -i, ffmpeg saute directement au bon endroit du fichier.
  if (o.start > 0) args.push('-ss', o.start.toFixed(3));

  const useVaapi = plan.mode === 'transcode' && o.hw === 'vaapi' && plan.burn == null && Boolean(v);
  if (useVaapi) args.push('-hwaccel', 'vaapi', '-hwaccel_device', o.vaapiDevice, '-hwaccel_output_format', 'vaapi');
  args.push('-i', o.file);

  if (v) {
    if (plan.mode === 'transcode') {
      const { w, h } = outputSize(v.width, v.height, o.maxHeight);
      const scale = w && h ? `scale=${w}:${h}` : `scale=-2:'min(${o.maxHeight},ih)'`;
      if (useVaapi) {
        args.push('-map', `0:${v.index}`, '-vf', w && h ? `scale_vaapi=w=${w}:h=${h}:format=nv12` : 'scale_vaapi=format=nv12');
        args.push('-c:v', 'h264_vaapi', '-qp', '23');
      } else {
        if (plan.burn != null) {
          args.push('-filter_complex', `[0:${v.index}][0:${plan.burn}]overlay,${scale},format=yuv420p[v]`, '-map', '[v]');
        } else {
          args.push('-map', `0:${v.index}`, '-vf', `${scale},format=yuv420p`);
        }
        args.push('-c:v', 'libx264', '-preset', o.preset, '-crf', '21', '-maxrate', '12M', '-bufsize', '24M', '-profile:v', 'high');
      }
      // Une image clé toutes les 2 s : le flux démarre vite et se découpe bien.
      args.push('-force_key_frames', 'expr:gte(t,n_forced*2)');
    } else {
      args.push('-map', `0:${v.index}`, '-c:v', 'copy');
      if (v.codec === 'hevc') args.push('-tag:v', 'hvc1');
    }
  }

  if (plan.audio != null) {
    args.push('-map', `0:${plan.audio}`);
    if (plan.audioCopy) args.push('-c:a', 'copy');
    else args.push('-c:a', 'aac', '-ac', '2', '-b:a', '192k');
  } else {
    args.push('-an');
  }

  args.push(
    '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
    '-max_muxing_queue_size', '2048',
    '-f', 'mp4', '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
    'pipe:1',
  );
  return args;
}
