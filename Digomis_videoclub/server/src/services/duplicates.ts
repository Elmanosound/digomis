// Repérage des doublons : même fichier en plusieurs endroits, ou même film / même
// épisode en plusieurs versions.
import path from 'path';
import { createHash } from 'crypto';
import type { DuplicateGroup, FileRef } from '@digomis-videoclub/shared';
import { prisma } from '../config/db.js';
import { sortTitle } from '../utils/parse.js';

export interface Candidate {
  kind: FileRef['kind'];
  id: string;
  filePath: string;
  fileSize: bigint;
  title: string;
  /** Deux fichiers qui partagent une clé sont la même vidéo. */
  keys: string[];
}

/** « Film CD1.avi », « Film - Partie 2.mkv » : morceaux d'un même film, pas des doublons. */
export function partNumber(filePath: string): string {
  const name = path.basename(filePath, path.extname(filePath));
  return /(?:^|[\s._\-([])(?:cd|dvd|disc|disque|part|partie|pt)[\s._-]?(\d{1,2})(?=$|[\s._\-)\]])/i.exec(name)?.[1] ?? '';
}

// En dessous, deux tailles égales ne veulent rien dire.
const MIN_SIZE = 1_000_000n;

/** Regroupe les fichiers reliés par au moins une clé, ou par une taille identique. */
export function groupDuplicates(files: Candidate[]): Candidate[][] {
  const parent = files.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const first = new Map<string, number>();
  files.forEach((f, i) => {
    const keys = f.fileSize >= MIN_SIZE ? [...f.keys, `taille:${f.fileSize}`] : f.keys;
    for (const k of keys) {
      const j = first.get(k);
      if (j === undefined) first.set(k, i);
      else parent[root(i)] = root(j);
    }
  });
  const groups = new Map<number, Candidate[]>();
  files.forEach((f, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), f]));
  return [...groups.values()]
    .filter((g) => g.length > 1)
    .map((g) => g.sort((a, b) => Number(b.fileSize - a.fileSize) || a.filePath.length - b.filePath.length || a.filePath.localeCompare(b.filePath)));
}

/** Empreinte d'un groupe : change si un fichier s'y ajoute ou en part. */
const groupKey = (g: Candidate[]) => createHash('sha256').update(g.map((f) => f.filePath).sort().join('\0')).digest('hex');

const code = (season: number, episode: number) => `S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`;

export async function findDuplicates(): Promise<{ groups: DuplicateGroup[]; keptCount: number }> {
  const [libraries, movies, episodes, unsorted, kept] = await Promise.all([
    prisma.library.findMany(),
    prisma.movie.findMany(),
    prisma.episode.findMany({ include: { series: { select: { title: true, year: true, tmdbId: true, matched: true } } } }),
    prisma.unsortedFile.findMany(),
    prisma.keptDuplicate.findMany(),
  ]);
  /** Fiche TMDB si elle est connue, sinon titre et année. */
  const identity = (x: { title: string; year: number | null; tmdbId: number | null; matched: boolean }) =>
    x.matched && x.tmdbId ? `tmdb:${x.tmdbId}` : `titre:${sortTitle(x.title)}|${x.year ?? ''}`;

  const libraryOf = new Map<string, string>();
  const add = (f: { id: string; libraryId: string; filePath: string; fileSize: bigint }, kind: FileRef['kind'], title: string, keys: string[]): Candidate => {
    libraryOf.set(f.id, f.libraryId);
    return { kind, id: f.id, filePath: f.filePath, fileSize: f.fileSize, title, keys };
  };
  const groups = groupDuplicates([
    ...movies.map((m) => add(m, 'movie', m.year ? `${m.title} (${m.year})` : m.title, [`film:${identity(m)}:${partNumber(m.filePath)}`])),
    ...episodes.map((e) => {
      const c = code(e.seasonNumber, e.episodeNumber);
      return add(e, 'episode', `${e.series.title} ${c}`, [`episode:${identity(e.series)}:${c}`]);
    }),
    ...unsorted.map((u) => add(u, 'unsorted', path.basename(u.filePath), [])),
  ]);

  const hidden = new Set(kept.map((k) => k.key));
  const shown = groups.filter((g) => !hidden.has(groupKey(g)));
  const libs = new Map(libraries.map((l) => [l.id, l]));
  return {
    keptCount: groups.length - shown.length,
    groups: shown
      .map((g): DuplicateGroup => ({
        key: groupKey(g),
        title: g[0].title,
        kind: g.every((f) => f.fileSize === g[0].fileSize) ? 'same' : 'version',
        files: g.map((f) => {
          const lib = libs.get(libraryOf.get(f.id)!)!;
          return {
            kind: f.kind,
            id: f.id,
            fileName: path.basename(f.filePath),
            folder: path.relative(lib.path, path.dirname(f.filePath)),
            libraryName: lib.name,
            fileSize: f.fileSize.toString(),
          };
        }),
      }))
      .sort((a, b) => a.title.localeCompare(b.title, 'fr', { numeric: true })),
  };
}
