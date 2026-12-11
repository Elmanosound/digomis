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
