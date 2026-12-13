// Propose une saison et un numéro d'épisode pour des fichiers qu'on regroupe en série.
import path from 'path';
import { parseEpisode, parseTitle, seasonFromFolder } from './parse.js';

export interface NumberedFile {
  season: number;
  episode: number;
}

const natural = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
/** Ordre « humain » : 2 avant 10. */
export const naturalCompare = (a: string, b: string) => natural.compare(a, b);

const stem = (filePath: string) => path.basename(filePath, path.extname(filePath));

/** Numéro lu dans un nom sans SxxEyy : « Partie 2 », « Naruto 012 »… */
function looseNumber(filePath: string): number | null {
  const title = parseTitle(stem(filePath)).title;
  const word = /(?:^|\s)(?:e|ep|[ée]pisode|partie|part|pt|cd|vol|volume|chapitre|tome)\s*(\d{1,4})(?=\s|$)/i.exec(title);
  if (word) return parseInt(word[1], 10);
  const lead = /^(\d{1,3})(?=[\s.)-])/.exec(title);
  if (lead) return parseInt(lead[1], 10);
  const all = [...title.matchAll(/(?:^|[\s#])(\d{1,3})(?=\s|$)/g)];
  return all.length ? parseInt(all[all.length - 1][1], 10) : null;
}

/**
 * `files` dans l'ordre voulu ; `taken` : épisodes déjà présents dans la série visée.
 * SxxEyy fait foi. Les simples numéros (« Partie 2 ») ne valent que s'ils sont
 * tous libres ; sinon les fichiers prennent la suite de la série, dans l'ordre.
 */
export function suggestNumbers(files: string[], taken: NumberedFile[] = []): NumberedFile[] {
  const key = (s: number, e: number) => `${s}x${e}`;
  const used = new Set(taken.map((t) => key(t.season, t.episode)));
  const guesses = files.map((f) => {
    const parsed = parseEpisode(f);
    return {
      season: parsed?.season ?? seasonFromFolder(path.basename(path.dirname(f))) ?? 1,
      episode: parsed?.episode ?? looseNumber(f),
      certain: parsed !== null,
    };
  });
  const looseClash = guesses.some((g) => !g.certain && g.episode !== null && used.has(key(g.season, g.episode)));
  // D'abord les numéros lus dans les noms…
  const sure = guesses.map(({ season, episode, certain }) => {
    if (episode === null || (looseClash && !certain) || used.has(key(season, episode))) return null;
    used.add(key(season, episode));
    return { season, episode };
  });
  // … puis les autres, après le dernier épisode déjà présent.
  return sure.map((found, i) => {
    if (found) return found;
    const { season } = guesses[i];
    let episode = 1 + Math.max(0, ...taken.filter((t) => t.season === season).map((t) => t.episode));
    while (used.has(key(season, episode))) episode++;
    used.add(key(season, episode));
    return { season, episode };
  });
}

/** Mots communs au début de tous les titres : « Toy Story 1 », « Toy Story 2 » → « Toy Story ». */
export function commonTitle(files: string[]): string {
  const titles = files.map((f) => (parseEpisode(f)?.showName ?? parseTitle(stem(f)).title).split(' '));
  const common: string[] = [];
  for (const [i, word] of (titles[0] ?? []).entries()) {
    if (!titles.every((t) => t[i]?.toLowerCase() === word.toLowerCase())) break;
    common.push(word);
  }
  // Retire ce qui annonce un numéro : « Vacances - partie », « Naruto 1 »…
  const isFiller = (w: string) => /^([\d\W_]+|e|ep|[ée]pisode|partie|part|pt|cd|vol|volume|chapitre|tome|saison|season)$/iu.test(w);
  while (common.length && isFiller(common[common.length - 1])) common.pop();
  if (common.length) return common.join(' ').replace(/[\s\-–:(]+$/, '');

  // Rien de commun dans les noms : le dossier, s'il est le même pour tous.
  const dirs = [...new Set(files.map((f) => path.dirname(f)))];
  if (dirs.length !== 1) return '';
  const isSeason = seasonFromFolder(path.basename(dirs[0])) !== null;
  return parseTitle(path.basename(isSeason ? path.dirname(dirs[0]) : dirs[0])).title;
}
