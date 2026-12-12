// Sous-titres « externes » posés à côté de la vidéo :
//   Film (2020).mkv  +  Film (2020).fr.srt  /  Film (2020).en.forced.vtt
import fs from 'fs/promises';
import path from 'path';
import type { SubtitleTrack } from '@digomis-videoclub/shared';

const SUB_EXT = new Set(['.srt', '.vtt']);

const LANG_LABELS: Record<string, string> = {
  fr: 'Français', fre: 'Français', fra: 'Français', french: 'Français',
  en: 'English', eng: 'English', english: 'English',
  es: 'Español', spa: 'Español', de: 'Deutsch', ger: 'Deutsch', deu: 'Deutsch',
  it: 'Italiano', ita: 'Italiano', pt: 'Português', por: 'Português',
  ja: '日本語', jpn: '日本語', ar: 'العربية', ara: 'العربية',
};

/** Nom lisible d'un code langue (fr, fre, fra, eng…) ; '' si inconnu. */
export function langLabel(code: string | null | undefined): string {
  const c = (code ?? '').toLowerCase();
  if (!c || c === 'und') return '';
  return LANG_LABELS[c] ?? c.toUpperCase();
}

/** Code langue sur 2 lettres pour <track srclang>. */
export function shortLang(code: string | null | undefined): string {
  const c = (code ?? '').toLowerCase();
  const map: Record<string, string> = { fre: 'fr', fra: 'fr', eng: 'en', spa: 'es', ger: 'de', deu: 'de', ita: 'it', por: 'pt', jpn: 'ja', ara: 'ar' };
  return map[c] ?? (c.length === 2 ? c : 'und');
}

export async function findSubtitleFiles(videoPath: string): Promise<{ file: string; track: SubtitleTrack }[]> {
  const dir = path.dirname(videoPath);
  const stem = path.basename(videoPath, path.extname(videoPath));
  let entries: string[];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return [];
  }

  return entries
    .filter((f) => SUB_EXT.has(path.extname(f).toLowerCase()) && f.startsWith(stem))
    .sort()
    .map((f, index) => {
      const tags = path
        .basename(f, path.extname(f))
        .slice(stem.length)
        .split('.')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const lang = tags.find((t) => LANG_LABELS[t]) ?? tags[0] ?? '';
      const extra = tags.filter((t) => t !== lang).join(', ');
      const label = (LANG_LABELS[lang] ?? (lang ? lang.toUpperCase() : 'Sous-titres')) + (extra ? ` (${extra})` : '');
      return { file: path.join(dir, f), track: { index, label, lang: lang.slice(0, 2) || 'und' } };
    });
}

/** Lit un .srt/.vtt et le renvoie au format WebVTT (seul format lu par <track>). */
export async function toWebVtt(file: string): Promise<string> {
  const buf = await fs.readFile(file);
  // Beaucoup de .srt français sont en Windows-1252 : si l'UTF-8 échoue, on bascule.
  let text = buf.toString('utf8');
  if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf);
  text = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');

  if (path.extname(file).toLowerCase() === '.vtt') return text;

  const body = text
    // Les horodatages SRT utilisent une virgule : 00:01:02,500 → 00:01:02.500
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
    // Les numéros de bloc ne sont pas nécessaires en VTT, mais sont tolérés.
    .trim();
  return `WEBVTT\n\n${body}\n`;
}

const TS = /(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})/g;

function fmt(t: number): string {
  const ms = Math.round(t * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  const p = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${p(h)}:${p(m)}:${p(s)}.${p(r, 3)}`;
}

/**
 * Décale les sous-titres de `offset` secondes vers l'arrière : un flux converti
 * qui démarre à 25:00 commence à 0, ses sous-titres doivent faire de même.
 * Les répliques déjà passées sont retirées.
 */
export function shiftVtt(vtt: string, offset: number): string {
  if (!offset) return vtt;
  const blocks = vtt.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  const out: string[] = [];
  for (const block of blocks) {
    const lines = block.split('\n');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i === -1) {
      out.push(block); // en-tête WEBVTT, NOTE, STYLE…
      continue;
    }
    const [left, right] = lines[i].split('-->');
    const toSec = (s: string) => {
      TS.lastIndex = 0;
      const m = TS.exec(s);
      return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : NaN;
    };
    const a = toSec(left);
    const b = toSec(right);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (b - offset <= 0) continue;
    // Les réglages de position après l'horodatage de fin sont conservés.
    const settings = right.replace(TS, '').trim();
    lines[i] = `${fmt(Math.max(0, a - offset))} --> ${fmt(b - offset)}${settings ? ` ${settings}` : ''}`;
    out.push(lines.join('\n'));
  }
  return out.join('\n\n').trimEnd() + '\n';
}
