// Applique les métadonnées TMDB aux films et séries de la base.
import { prisma } from '../config/db.js';
import { logger } from '../config/logger.js';
import { sortTitle } from '../utils/parse.js';
import * as tmdb from './tmdb.js';

/** Identifie un film (recherche auto, ou tmdbId imposé par l'admin). */
export async function matchMovie(movieId: string, forcedTmdbId?: number): Promise<boolean> {
  const movie = await prisma.movie.findUniqueOrThrow({ where: { id: movieId } });
  try {
    const tmdbId = forcedTmdbId ?? (await tmdb.findMovie(movie.title, movie.year))?.id;
    if (!tmdbId) {
      await prisma.movie.update({ where: { id: movieId }, data: { metadataCheckedAt: new Date() } });
      return false;
    }
    const meta = await tmdb.movieDetails(tmdbId);
    await prisma.movie.update({
      where: { id: movieId },
      data: { ...meta, sortTitle: sortTitle(meta.title), matched: true, metadataCheckedAt: new Date() },
    });
    return true;
  } catch (err) {
    logger.warn({ err, movieId, title: movie.title }, 'Métadonnées du film indisponibles');
    return false;
  }
}

/** Identifie une série puis renseigne ses épisodes saison par saison. */
export async function matchSeries(seriesId: string, forcedTmdbId?: number): Promise<boolean> {
  const series = await prisma.series.findUniqueOrThrow({ where: { id: seriesId } });
  try {
    const tmdbId = forcedTmdbId ?? (await tmdb.findSeries(series.title, series.year))?.id;
    if (!tmdbId) {
      await prisma.series.update({ where: { id: seriesId }, data: { metadataCheckedAt: new Date() } });
      return false;
    }
    const meta = await tmdb.seriesDetails(tmdbId);
    await prisma.series.update({
      where: { id: seriesId },
      data: { ...meta, sortTitle: sortTitle(meta.title), matched: true, metadataCheckedAt: new Date() },
    });
    await refreshEpisodes(seriesId, tmdbId);
    return true;
  } catch (err) {
    logger.warn({ err, seriesId, title: series.title }, 'Métadonnées de la série indisponibles');
    return false;
  }
}

/** Titres, résumés et vignettes des épisodes présents sur le disque. */
export async function refreshEpisodes(seriesId: string, tmdbId: number) {
  const episodes = await prisma.episode.findMany({ where: { seriesId } });
  const seasons = [...new Set(episodes.map((e) => e.seasonNumber))];
  for (const season of seasons) {
    const metas = await tmdb.seasonEpisodes(tmdbId, season);
    const byNumber = new Map(metas.map((m) => [m.episodeNumber, m]));
    for (const ep of episodes.filter((e) => e.seasonNumber === season)) {
      const m = byNumber.get(ep.episodeNumber);
      if (!m) continue;
      await prisma.episode.update({
        where: { id: ep.id },
        data: { title: m.title, overview: m.overview, stillPath: m.stillPath, airDate: m.airDate, runtime: m.runtime },
      });
    }
  }
}
