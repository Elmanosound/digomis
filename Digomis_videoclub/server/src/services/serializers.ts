// Conversion des lignes Prisma vers les types publics de l'API.
import path from 'path';
import type {
  CollectionSummary,
  Episode as EpisodeDto,
  MovieDetail,
  MovieSummary,
  Progress,
  SeriesSummary,
  SubtitleTrack,
} from '@digomis-videoclub/shared';
import type { Episode, Movie, Series, WatchProgress } from '../generated/prisma/client.js';

export function toProgress(p: WatchProgress | null | undefined): Progress | null {
  if (!p) return null;
  return { position: p.position, duration: p.duration, completed: p.completed, updatedAt: p.updatedAt.toISOString() };
}

export function toMovieSummary(m: Movie, progress?: WatchProgress | null): MovieSummary {
  return {
    id: m.id,
    title: m.title,
    year: m.year,
    posterPath: m.posterPath,
    backdropPath: m.backdropPath,
    rating: m.rating,
    genres: m.genres,
    matched: m.matched,
    kidsAllowed: m.kidsAllowed,
    addedAt: m.addedAt.toISOString(),
    progress: toProgress(progress),
  };
}

export function toMovieDetail(
  m: Movie,
  progress: WatchProgress | null,
  subtitles: SubtitleTrack[],
  collections: MovieDetail['collections'] = [],
  inList = false,
): MovieDetail {
  return {
    ...toMovieSummary(m, progress),
    originalTitle: m.originalTitle,
    overview: m.overview,
    tagline: m.tagline,
    releaseDate: m.releaseDate,
    runtime: m.runtime,
    tmdbId: m.tmdbId,
    fileName: path.basename(m.filePath),
    fileSize: m.fileSize.toString(),
    subtitles,
    inList,
    collections,
  };
}

/** `movies` dans l'ordre de la collection. */
export function toCollectionSummary(c: {
  id: string;
  title: string;
  movies: { movie: Pick<Movie, 'posterPath' | 'backdropPath'> }[];
}): CollectionSummary {
  return {
    id: c.id,
    title: c.title,
    movieCount: c.movies.length,
    posterPaths: c.movies.flatMap((m) => m.movie.posterPath ?? []).slice(0, 4),
    backdropPath: c.movies.find((m) => m.movie.backdropPath)?.movie.backdropPath ?? null,
  };
}

export function toSeriesSummary(
  s: Series & { episodes?: Pick<Episode, 'seasonNumber'>[]; _count?: { episodes: number } },
): SeriesSummary {
  const seasons = new Set((s.episodes ?? []).map((e) => e.seasonNumber));
  return {
    id: s.id,
    title: s.title,
    year: s.year,
    posterPath: s.posterPath,
    backdropPath: s.backdropPath,
    rating: s.rating,
    genres: s.genres,
    matched: s.matched,
    kidsAllowed: s.kidsAllowed,
    addedAt: s.addedAt.toISOString(),
    episodeCount: s._count?.episodes ?? s.episodes?.length ?? 0,
    seasonCount: seasons.size,
  };
}

export function toEpisode(e: Episode, progress?: WatchProgress | null): EpisodeDto {
  return {
    id: e.id,
    seasonNumber: e.seasonNumber,
    episodeNumber: e.episodeNumber,
    title: e.title,
    overview: e.overview,
    stillPath: e.stillPath,
    airDate: e.airDate,
    runtime: e.runtime,
    fileName: path.basename(e.filePath),
    progress: toProgress(progress),
  };
}

export const episodeCode = (e: Pick<Episode, 'seasonNumber' | 'episodeNumber'>) =>
  `S${String(e.seasonNumber).padStart(2, '0')}E${String(e.episodeNumber).padStart(2, '0')}`;
