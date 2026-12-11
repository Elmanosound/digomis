// Déduction titre / année / saison / épisode à partir des noms de fichiers,
// selon les conventions courantes (Plex, Jellyfin, releases « scène »).

import path from 'path';

export const VIDEO_EXTENSIONS = new Set([
  '.mp4', '.m4v', '.mkv', '.webm', '.mov', '.avi', '.ts', '.m2ts', '.wmv', '.mpg', '.mpeg', '.ogv',
]);

export function isVideoFile(file: string): boolean {
  return VIDEO_EXTENSIONS.has(path.extname(file).toLowerCase());
}

// Mots qui marquent la fin du titre dans un nom de release.
const RELEASE_TAGS =
  /\b(2160p|1080p|1080i|720p|576p|480p|4k|uhd|hdr10?|dv|bluray|blu-ray|bdrip|brrip|bdremux|remux|webrip|web-?dl|hdtv|dvdrip|dvdscr|hdrip|x264|x265|h\.?264|h\.?265|hevc|avc|10bit|aac|ac3|dts|ddp?5\.1|atmos|multi|vff|vfq|vfi|vf2|vostfr|truefrench|subfrench|proper|repack|extended|unrated|remastered|imax)\b/i;

const YEAR = /(?:^|[\s(\[])((?:19|20)\d{2})(?=[\s)\]]|$)/g;

function clean(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ') // [tags] {tags}
    .replace(/[._]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tidyTitle(s: string): string {
  return s
    .replace(/[\s\-–(]+$/g, '')
    .replace(/^[\s\-–]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ParsedTitle {
  title: string;
  year: number | null;
}

/** "The.Matrix.1999.1080p.BluRay.x264" → { title: "The Matrix", year: 1999 } */
export function parseTitle(name: string): ParsedTitle {
  const text = clean(name);

  // On prend la DERNIÈRE année plausible qui n'est pas en tout début de nom :
  // "2001 L'Odyssée de l'espace (1968)" → 1968, titre "2001 L'Odyssée de l'espace".
  let yearMatch: RegExpExecArray | null = null;
  for (const m of text.matchAll(YEAR)) {
    if (m.index! + m[0].indexOf(m[1]) > 0) yearMatch = m as RegExpExecArray;
  }

  if (yearMatch) {
    const yearPos = yearMatch.index! + yearMatch[0].indexOf(yearMatch[1]);
    const title = tidyTitle(text.slice(0, yearPos));
    if (title) return { title, year: parseInt(yearMatch[1], 10) };
  }

  const tag = RELEASE_TAGS.exec(text);
  const title = tidyTitle(tag && tag.index > 0 ? text.slice(0, tag.index) : text);
  return { title: title || text, year: null };
}

// Noms de fichiers sans intérêt : on utilise alors le nom du dossier parent.
const GENERIC_NAMES = /^(movie|film|video|sample|trailer|bande[- ]annonce|vts_\d+_\d+|\d+)$/i;

/**
 * Titre d'un film : nom du fichier, ou du dossier parent s'il est plus
 * informatif (ex. "/Films/Le Prénom (2012)/lp-1080p.mkv").
 */
export function parseMovie(filePath: string): ParsedTitle {
  const base = path.basename(filePath, path.extname(filePath));
  const fromFile = parseTitle(base);
  const parentName = path.basename(path.dirname(filePath));
  const fromParent = parentName ? parseTitle(parentName) : null;

  if (fromParent?.year && (!fromFile.year || GENERIC_NAMES.test(fromFile.title))) {
    return fromParent;
  }
  if (GENERIC_NAMES.test(fromFile.title) && fromParent) return fromParent;
  return fromFile;
}

export interface ParsedEpisode {
  season: number;
  episode: number;
  /** Nom de la série lu dans le fichier (avant SxxEyy), s'il y en a un. */
  showName: string | null;
}

/** Numéro de saison d'un dossier "Season 02", "Saison 2", "S02". */
export function seasonFromFolder(folder: string): number | null {
  const m = /^(?:season|saison|series|s)\s*[._-]?\s*(\d{1,3})$/i.exec(folder.trim());
  if (m) return parseInt(m[1], 10);
  if (/^(specials?|sp[ée]ciaux|extras?)$/i.test(folder.trim())) return 0;
  return null;
}

export function parseEpisode(filePath: string): ParsedEpisode | null {
  const base = path.basename(filePath, path.extname(filePath));
  const text = clean(base);
  const showFrom = (idx: number) => {
    const name = tidyTitle(text.slice(0, idx));
    return name ? parseTitle(name).title : null;
  };

  // S01E02, s1e2, S01E02E03, S01 E02
  let m = /\bS(\d{1,3})\s?[-.]?\s?E(\d{1,4})/i.exec(text);
  if (m) return { season: +m[1], episode: +m[2], showName: showFrom(m.index) };

  // 1x02
  m = /\b(\d{1,2})x(\d{2,3})\b/i.exec(text);
  if (m) return { season: +m[1], episode: +m[2], showName: showFrom(m.index) };

  // "Saison 1 Épisode 2" / "Season 1 Episode 2"
  m = /\b(?:season|saison)\s*(\d{1,3})\s*[-,]?\s*(?:episode|[ée]pisode|ep)\s*(\d{1,4})/i.exec(text);
  if (m) return { season: +m[1], episode: +m[2], showName: showFrom(m.index) };

  // Fichier dans un dossier de saison : "E05", "Episode 5", "05 - Titre"
  const season = seasonFromFolder(path.basename(path.dirname(filePath)));
  if (season !== null) {
    m = /\b(?:E|Ep|Episode|[ÉE]pisode)\s?(\d{1,4})\b/i.exec(text) ?? /^(\d{1,3})(?=\s|-|$)/.exec(text);
    if (m) return { season, episode: +m[1], showName: null };
  }
  return null;
}

/** Clé de tri : sans article initial ni accents. */
export function sortTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^(the|a|an|le|la|les|l'|un|une|des)\s+/i, '')
    .replace(/^l'/i, '')
    .toLowerCase()
    .trim();
}
