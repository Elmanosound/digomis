// Classement à la main : film ↔ épisode, regroupement en série.
// Le classement tient dans la base : un scan ne touche pas à un fichier déjà
// connu, quel que soit son type (voir scanner.ts).
import path from 'path';
import { randomUUID } from 'crypto';
import type { FileRef, SeriesPreview } from '@digomis-videoclub/shared';
import { prisma } from '../config/db.js';
import { tmdbEnabled } from '../config/env.js';
import { logger } from '../config/logger.js';
import { conflict, notFound } from '../utils/errors.js';
import { commonTitle, naturalCompare, suggestNumbers } from '../utils/episode-numbers.js';
import { parseEpisode, parseMovie, parseTitle, sortTitle } from '../utils/parse.js';
import { matchMovie, matchSeries, refreshEpisodes } from './metadata.js';
import type { Prisma } from '../generated/prisma/client.js';

type Db = Prisma.TransactionClient;

interface FileRow extends FileRef {
  libraryId: string;
  filePath: string;
  fileSize: bigint;
  addedAt: Date;
  /** Autorisé aux enfants (pour un épisode : sa série). */
  kidsAllowed: boolean;
  /** Épisodes seulement. */
  seriesId: string | null;
  seasonNumber: number | null;
  episodeNumber: number | null;
}

/** Retrouve les fichiers demandés, dans l'ordre demandé. */
async function loadFiles(db: Db, refs: FileRef[]): Promise<FileRow[]> {
  const byKind = (kind: FileRef['kind']) => ({
    where: { id: { in: refs.filter((r) => r.kind === kind).map((r) => r.id) } },
  });
  const rows = new Map<string, FileRow>();
  const none = { seriesId: null, seasonNumber: null, episodeNumber: null };
  for (const m of await db.movie.findMany(byKind('movie'))) rows.set(m.id, { ...none, ...m, kind: 'movie' });
  for (const e of await db.episode.findMany({ ...byKind('episode'), include: { series: { select: { kidsAllowed: true } } } })) {
    rows.set(e.id, { ...e, kind: 'episode', kidsAllowed: e.series.kidsAllowed });
  }
  for (const u of await db.unsortedFile.findMany(byKind('unsorted'))) rows.set(u.id, { ...none, ...u, kind: 'unsorted', kidsAllowed: false });
  return refs.map((r) => {
    const row = rows.get(r.id);
    if (!row) throw notFound('Un des fichiers a changé entre-temps : rechargez la page');
    return row;
  });
}

/** Retire les séries vidées par un déplacement. */
const removeEmptySeries = (db: Db, files: FileRow[]) =>
  db.series.deleteMany({
    where: { id: { in: files.flatMap((f) => f.seriesId ?? []) }, episodes: { none: {} } },
  });

/** Laisse les fiches TMDB se terminer en arrière-plan si elles tardent. */
async function withinSeconds(work: Promise<unknown>, seconds: number) {
  const safe = work.catch((err) => logger.warn({ err }, 'Fiches TMDB incomplètes après un classement'));
  await Promise.race([safe, new Promise((r) => setTimeout(r, seconds * 1000))]);
}

const code = (season: number, episode: number) =>
  `S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`;

/** Titre et numéros proposés, avant de valider. */
export async function previewSeries(refs: FileRef[], seriesId?: string): Promise<SeriesPreview> {
  const files = (await loadFiles(prisma, refs)).sort((a, b) => naturalCompare(a.filePath, b.filePath));
  const already = seriesId
    ? await prisma.episode.findMany({ where: { seriesId, id: { notIn: files.map((f) => f.id) } } })
    : [];
  const used = already.map((e) => ({ season: e.seasonNumber, episode: e.episodeNumber }));
  const numbers = new Map<string, { season: number; episode: number }>();

  // Les épisodes déjà numérotés gardent leur numéro s'il est libre.
  for (const f of files) {
    if (f.seasonNumber === null || f.episodeNumber === null) continue;
    const n = { season: f.seasonNumber, episode: f.episodeNumber };
    if (used.some((u) => u.season === n.season && u.episode === n.episode)) continue;
    used.push(n);
    numbers.set(f.id, n);
  }
  const rest = files.filter((f) => !numbers.has(f.id));
  suggestNumbers(rest.map((f) => f.filePath), used).forEach((n, i) => numbers.set(rest[i].id, n));

  return {
    title: commonTitle(files.map((f) => f.filePath)),
    items: files
      .map((f) => ({ kind: f.kind, id: f.id, fileName: path.basename(f.filePath), ...numbers.get(f.id)! }))
      .sort((a, b) => a.season - b.season || a.episode - b.episode),
  };
}

export interface MoveToSeriesInput {
  /** Série existante… */
  seriesId?: string;
  /** … ou titre de la nouvelle. */
  title?: string;
  /** Chercher la fiche de la nouvelle série sur TMDB (oui par défaut). */
  lookup?: boolean;
  items: (FileRef & { season: number; episode: number })[];
}

/** Range des fichiers (films, épisodes, non classés) comme épisodes d'une série. */
export async function moveToSeries(input: MoveToSeriesInput): Promise<string> {
  const wanted = new Set<string>();
  for (const it of input.items) {
    const c = code(it.season, it.episode);
    if (wanted.has(c)) throw conflict(`Deux fichiers portent le même numéro : ${c}`);
    wanted.add(c);
  }

  const seriesId = await prisma.$transaction(
    async (db) => {
      const files = await loadFiles(db, input.items);
      const series = await targetSeries(db, input, files);

      const others = await db.episode.findMany({ where: { seriesId: series.id, id: { notIn: files.map((f) => f.id) } } });
      const clash = others.find((e) => wanted.has(code(e.seasonNumber, e.episodeNumber)));
      if (clash) throw conflict(`${code(clash.seasonNumber, clash.episodeNumber)} existe déjà dans « ${series.title} »`);

      for (const [i, f] of files.entries()) {
        const numbers = { seasonNumber: input.items[i].season, episodeNumber: input.items[i].episode };
        if (f.kind === 'episode') {
          const changed =
            f.seriesId !== series.id || f.seasonNumber !== numbers.seasonNumber || f.episodeNumber !== numbers.episodeNumber;
          // La fiche TMDB de l'ancien numéro ne vaut plus ; la bonne est relue plus bas.
          const reset = changed && series.matched
            ? { title: null, overview: null, stillPath: null, airDate: null, runtime: null }
            : {};
          await db.episode.update({ where: { id: f.id }, data: { ...numbers, ...reset, seriesId: series.id } });
          continue;
        }
        // « Anniversaire.mp4 » → « Anniversaire », remplacé par la fiche TMDB s'il y en a une.
        const named = !series.matched && parseEpisode(f.filePath) === null;
        const episode = await db.episode.create({
          data: {
            ...numbers,
            seriesId: series.id,
            libraryId: f.libraryId,
            filePath: f.filePath,
            fileSize: f.fileSize,
            addedAt: f.addedAt,
            title: named ? parseTitle(path.basename(f.filePath, path.extname(f.filePath))).title : null,
          },
        });
        if (f.kind === 'movie') {
          // Chacun garde sa position de lecture.
          await db.watchProgress.updateMany({ where: { movieId: f.id }, data: { movieId: null, episodeId: episode.id } });
          // « Ma liste » : la série prend la place du film.
          const listed = await db.listEntry.findMany({ where: { movieId: f.id } });
          await db.listEntry.createMany({ data: listed.map(({ userId, addedAt }) => ({ userId, addedAt, seriesId: series.id })), skipDuplicates: true });
          await db.movie.delete({ where: { id: f.id } });
        } else {
          await db.unsortedFile.delete({ where: { id: f.id } });
        }
      }
      await removeEmptySeries(db, files);
      await db.series.update({ where: { id: series.id }, data: { updatedAt: new Date() } });
      return series.id;
    },
    { timeout: 60_000 },
  );

  if (tmdbEnabled) {
    const series = await prisma.series.findUnique({ where: { id: seriesId } });
    if (series?.matched && series.tmdbId) await withinSeconds(refreshEpisodes(seriesId, series.tmdbId), 8);
    else if (!input.seriesId && input.lookup !== false) await withinSeconds(matchSeries(seriesId), 8);
  }
  return seriesId;
}

async function targetSeries(db: Db, input: MoveToSeriesInput, files: FileRow[]) {
  if (input.seriesId) {
    const series = await db.series.findUnique({ where: { id: input.seriesId } });
    if (!series) throw notFound('Série introuvable');
    return series;
  }
  const title = input.title!;
  return db.series.create({
    data: {
      libraryId: files[0].libraryId,
      folderKey: `#${randomUUID()}`,
      title,
      sortTitle: sortTitle(title),
      genres: [],
      // Autorisée aux enfants seulement si tout ce qu'elle contient l'était.
      kidsAllowed: files.every((f) => f.kidsAllowed),
      // Recherche refusée : les prochains scans ne doivent pas en lancer une non plus.
      metadataCheckedAt: input.lookup === false ? new Date() : null,
    },
  });
}

/** Range des fichiers comme films indépendants. */
export async function moveToMovies(refs: FileRef[]): Promise<string[]> {
  const ids = await prisma.$transaction(
    async (db) => {
      const files = await loadFiles(db, refs);
      const created: string[] = [];
      for (const f of files) {
        if (f.kind === 'movie') continue;
        const { title, year } = parseMovie(f.filePath);
        const movie = await db.movie.create({
          data: {
            libraryId: f.libraryId,
            filePath: f.filePath,
            fileSize: f.fileSize,
            addedAt: f.addedAt,
            title,
            year,
            sortTitle: sortTitle(title),
            genres: [],
            kidsAllowed: f.kidsAllowed,
          },
        });
        created.push(movie.id);
        if (f.kind === 'episode') {
          await db.watchProgress.updateMany({ where: { episodeId: f.id }, data: { episodeId: null, movieId: movie.id } });
          await db.episode.delete({ where: { id: f.id } });
        } else {
          await db.unsortedFile.delete({ where: { id: f.id } });
        }
      }
      await removeEmptySeries(db, files);
      return created;
    },
    { timeout: 60_000 },
  );

  if (tmdbEnabled) {
    const matchAll = async () => {
      for (const id of ids) await matchMovie(id);
    };
    await withinSeconds(matchAll(), 8);
  }
  return ids;
}

/**
 * Retire des fichiers du catalogue, sans toucher au disque. Ils sont notés dans
 * IgnoredFile pour que les scans ne les remettent pas.
 */
export async function ignoreFiles(refs: FileRef[], seriesIds: string[]): Promise<void> {
  await prisma.$transaction(
    async (db) => {
      const episodes = await db.episode.findMany({ where: { seriesId: { in: seriesIds } }, select: { id: true } });
      const all = new Map(refs.map((r) => [r.id, r]));
      for (const e of episodes) all.set(e.id, { kind: 'episode', id: e.id });
      const files = await loadFiles(db, [...all.values()]);
      await db.ignoredFile.createMany({
        data: files.map((f) => ({ libraryId: f.libraryId, filePath: f.filePath, fileSize: f.fileSize })),
        skipDuplicates: true,
      });
      const where = { id: { in: files.map((f) => f.id) } };
      await db.movie.deleteMany({ where });
      await db.episode.deleteMany({ where });
      await db.unsortedFile.deleteMany({ where });
      await removeEmptySeries(db, files);
    },
    { timeout: 60_000 },
  );
}

/**
 * Supprime une bibliothèque de l'index. Ses séries qui contiennent aussi des
 * fichiers d'une autre bibliothèque passent à celle-ci, au lieu de les entraîner.
 */
export async function deleteLibrary(libraryId: string): Promise<boolean> {
  return prisma.$transaction(async (db) => {
    if (!(await db.library.findUnique({ where: { id: libraryId } }))) return false;
    const elsewhere = { libraryId: { not: libraryId } };
    const shared = await db.series.findMany({
      where: { libraryId, episodes: { some: elsewhere } },
      include: { episodes: { where: elsewhere, take: 1 } },
    });
    for (const s of shared) {
      await db.series.update({
        where: { id: s.id },
        data: { libraryId: s.episodes[0].libraryId, folderKey: `#${randomUUID()}` },
      });
    }
    await db.library.delete({ where: { id: libraryId } });
    await db.series.deleteMany({ where: { episodes: { none: {} } } });
    return true;
  });
}
