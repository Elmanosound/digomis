// Consultation du catalogue : accueil, films, séries, recherche.
import { Router } from 'express';
import { z } from 'zod';
import type { CollectionDetail, ContinueItem, HomeData, Paginated, MovieSummary, SeriesDetail, SeriesSummary } from '@digomis-videoclub/shared';
import { prisma } from '../config/db.js';
import { notFound } from '../utils/errors.js';
import { findSubtitleFiles } from '../services/subtitles.js';
import {
  episodeCode,
  toCollectionSummary,
  toEpisode,
  toMovieDetail,
  toMovieSummary,
  toProgress,
  toSeriesSummary,
} from '../services/serializers.js';
import type { Prisma } from '../generated/prisma/client.js';

const router = Router();

const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  genre: z.string().trim().max(60).optional(),
  sort: z.enum(['added', 'title', 'year', 'rating']).default('added'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(60),
});

function orderBy(sort: string) {
  switch (sort) {
    case 'title':
      return [{ sortTitle: 'asc' as const }];
    case 'year':
      return [{ year: { sort: 'desc' as const, nulls: 'last' as const } }, { sortTitle: 'asc' as const }];
    case 'rating':
      return [{ rating: { sort: 'desc' as const, nulls: 'last' as const } }, { sortTitle: 'asc' as const }];
    default:
      return [{ addedAt: 'desc' as const }];
  }
}

const withPosters = {
  movies: { orderBy: { position: 'asc' as const }, select: { movie: { select: { posterPath: true, backdropPath: true } } } },
};

// ── Accueil ──────────────────────────────────────────────────
router.get('/home', async (req, res) => {
  const userId = req.user!.id;

  const [progress, recentMovies, recentSeries, collections] = await Promise.all([
    prisma.watchProgress.findMany({
      where: { userId, completed: false, position: { gt: 15 } },
      orderBy: { updatedAt: 'desc' },
      take: 12,
      include: { movie: true, episode: { include: { series: true } } },
    }),
    prisma.movie.findMany({
      orderBy: { addedAt: 'desc' },
      take: 18,
      include: { progress: { where: { userId } } },
    }),
    prisma.series.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 18,
      include: { episodes: { select: { seasonNumber: true } } },
    }),
    prisma.collection.findMany({ where: { movies: { some: {} } }, orderBy: { updatedAt: 'desc' }, take: 18, include: withPosters }),
  ]);

  const continueWatching: ContinueItem[] = progress.flatMap((p): ContinueItem[] => {
    if (p.movie) {
      return [{
        kind: 'movie',
        id: p.movie.id,
        title: p.movie.title,
        subtitle: p.movie.year ? String(p.movie.year) : null,
        imagePath: p.movie.backdropPath,
        posterPath: p.movie.posterPath,
        progress: toProgress(p)!,
      }];
    }
    if (p.episode) {
      const e = p.episode;
      return [{
        kind: 'episode',
        id: e.id,
        title: e.series.title,
        subtitle: `${episodeCode(e)}${e.title ? ` · ${e.title}` : ''}`,
        imagePath: e.stillPath ?? e.series.backdropPath,
        posterPath: e.series.posterPath,
        progress: toProgress(p)!,
      }];
    }
    return [];
  });

  // Film « à l'affiche » : un film identifié avec une image de fond, au hasard.
  const withBackdrop = recentMovies.filter((m) => m.backdropPath && m.overview);
  const pick = withBackdrop[Math.floor(Math.random() * withBackdrop.length)];

  const data: HomeData = {
    featured: pick ? toMovieDetail(pick, pick.progress[0] ?? null, []) : null,
    continueWatching,
    recentMovies: recentMovies.map((m) => toMovieSummary(m, m.progress[0])),
    recentSeries: recentSeries.map(toSeriesSummary),
    collections: collections.map(toCollectionSummary),
  };
  res.json(data);
});

// ── Films ────────────────────────────────────────────────────
router.get('/movies', async (req, res) => {
  const q = listQuery.parse(req.query);
  const where: Prisma.MovieWhereInput = {
    ...(q.search ? { OR: [{ title: { contains: q.search, mode: 'insensitive' } }, { originalTitle: { contains: q.search, mode: 'insensitive' } }] } : {}),
    ...(q.genre ? { genres: { has: q.genre } } : {}),
  };
  const [total, movies] = await Promise.all([
    prisma.movie.count({ where }),
    prisma.movie.findMany({
      where,
      orderBy: orderBy(q.sort),
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: { progress: { where: { userId: req.user!.id } } },
    }),
  ]);
  const body: Paginated<MovieSummary> = {
    items: movies.map((m) => toMovieSummary(m, m.progress[0])),
    total,
    page: q.page,
    pageSize: q.pageSize,
  };
  res.json(body);
});

router.get('/movies/:id', async (req, res) => {
  const movie = await prisma.movie.findUnique({
    where: { id: req.params.id },
    include: {
      progress: { where: { userId: req.user!.id } },
      collections: { select: { collection: { select: { id: true, title: true } } }, orderBy: { collection: { sortTitle: 'asc' } } },
    },
  });
  if (!movie) throw notFound('Film introuvable');
  const subs = await findSubtitleFiles(movie.filePath);
  res.json(toMovieDetail(movie, movie.progress[0] ?? null, subs.map((s) => s.track), movie.collections.map((c) => c.collection)));
});

// ── Séries ───────────────────────────────────────────────────
router.get('/series', async (req, res) => {
  const q = listQuery.parse(req.query);
  const where: Prisma.SeriesWhereInput = {
    ...(q.search ? { OR: [{ title: { contains: q.search, mode: 'insensitive' } }, { originalTitle: { contains: q.search, mode: 'insensitive' } }] } : {}),
    ...(q.genre ? { genres: { has: q.genre } } : {}),
  };
  const [total, series] = await Promise.all([
    prisma.series.count({ where }),
    prisma.series.findMany({
      where,
      orderBy: orderBy(q.sort),
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: { episodes: { select: { seasonNumber: true } } },
    }),
  ]);
  const body: Paginated<SeriesSummary> = { items: series.map(toSeriesSummary), total, page: q.page, pageSize: q.pageSize };
  res.json(body);
});

router.get('/series/:id', async (req, res) => {
  const series = await prisma.series.findUnique({
    where: { id: req.params.id },
    include: {
      episodes: {
        orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }],
        include: { progress: { where: { userId: req.user!.id } } },
      },
    },
  });
  if (!series) throw notFound('Série introuvable');

  const seasons = new Map<number, ReturnType<typeof toEpisode>[]>();
  for (const e of series.episodes) {
    const list = seasons.get(e.seasonNumber) ?? [];
    list.push(toEpisode(e, e.progress[0]));
    seasons.set(e.seasonNumber, list);
  }

  // Prochain épisode : celui en cours, sinon le suivant du dernier terminé,
  // sinon le tout premier. Les épisodes spéciaux (saison 0) passent en dernier.
  const eps = [...series.episodes.filter((e) => e.seasonNumber > 0), ...series.episodes.filter((e) => e.seasonNumber === 0)];
  const inProgress = eps
    .filter((e) => e.progress[0] && !e.progress[0].completed && e.progress[0].position > 15)
    .sort((a, b) => +b.progress[0].updatedAt - +a.progress[0].updatedAt)[0];
  let lastDoneIdx = -1;
  eps.forEach((e, i) => {
    if (e.progress[0]?.completed) lastDoneIdx = i;
  });
  const next = inProgress ?? eps[lastDoneIdx + 1] ?? null;

  const body: SeriesDetail = {
    ...toSeriesSummary(series),
    originalTitle: series.originalTitle,
    overview: series.overview,
    firstAirDate: series.firstAirDate,
    tmdbId: series.tmdbId,
    seasons: [...seasons.entries()]
      .sort(([a], [b]) => (a === 0 ? 1 : b === 0 ? -1 : a - b)) // spéciaux à la fin
      .map(([seasonNumber, episodes]) => ({ seasonNumber, episodes })),
    nextUp: next
      ? { id: next.id, seasonNumber: next.seasonNumber, episodeNumber: next.episodeNumber, title: next.title }
      : null,
  };
  res.json(body);
});

// ── Collections ──────────────────────────────────────────────
router.get('/collections', async (_req, res) => {
  const collections = await prisma.collection.findMany({ orderBy: { sortTitle: 'asc' }, include: withPosters });
  res.json({ collections: collections.map(toCollectionSummary) });
});

router.get('/collections/:id', async (req, res) => {
  const c = await prisma.collection.findUnique({
    where: { id: req.params.id },
    include: {
      movies: {
        orderBy: { position: 'asc' },
        include: { movie: { include: { progress: { where: { userId: req.user!.id } } } } },
      },
    },
  });
  if (!c) throw notFound('Collection introuvable');
  const body: CollectionDetail = {
    ...toCollectionSummary(c),
    overview: c.overview,
    movies: c.movies.map((m) => toMovieSummary(m.movie, m.movie.progress[0])),
  };
  res.json(body);
});

// ── Genres (filtres) ─────────────────────────────────────────
router.get('/genres', async (_req, res) => {
  const [movies, series] = await Promise.all([
    prisma.movie.findMany({ select: { genres: true } }),
    prisma.series.findMany({ select: { genres: true } }),
  ]);
  const count = (rows: { genres: string[] }[]) =>
    [...new Set(rows.flatMap((r) => r.genres))].sort((a, b) => a.localeCompare(b, 'fr'));
  res.json({ movies: count(movies), series: count(series) });
});

export default router;
