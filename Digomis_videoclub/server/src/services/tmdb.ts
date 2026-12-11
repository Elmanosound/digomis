// Client minimal pour l'API The Movie Database (https://developer.themoviedb.org).
import { env, tmdbEnabled } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { TmdbSearchResult } from '@digomis-videoclub/shared';

const BASE = 'https://api.themoviedb.org/3';

async function tmdb<T>(endpoint: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  if (!tmdbEnabled) throw new Error('TMDB non configuré (TMDB_API_KEY ou TMDB_READ_TOKEN)');

  const url = new URL(BASE + endpoint);
  url.searchParams.set('language', env.TMDB_LANGUAGE);
  if (env.TMDB_API_KEY) url.searchParams.set('api_key', env.TMDB_API_KEY);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (env.TMDB_READ_TOKEN) headers.Authorization = `Bearer ${env.TMDB_READ_TOKEN}`;

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
    if (res.status === 429) {
      // Limite de débit TMDB : on patiente un peu et on réessaie.
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`TMDB ${endpoint} → HTTP ${res.status}`);
    return (await res.json()) as T;
  }
  throw new Error(`TMDB ${endpoint} → trop de requêtes`);
}

interface TmdbMovieHit {
  id: number;
  title: string;
  release_date?: string;
  poster_path: string | null;
  overview: string;
}
interface TmdbTvHit {
  id: number;
  name: string;
  first_air_date?: string;
  poster_path: string | null;
  overview: string;
}

const yearOf = (d?: string | null) => (d && /^\d{4}/.test(d) ? parseInt(d.slice(0, 4), 10) : null);

export async function searchMovies(query: string, year?: number | null): Promise<TmdbSearchResult[]> {
  const r = await tmdb<{ results: TmdbMovieHit[] }>('/search/movie', { query, year: year ?? undefined });
  return r.results.map((m) => ({
    id: m.id,
    title: m.title,
    year: yearOf(m.release_date),
    posterPath: m.poster_path,
    overview: m.overview,
  }));
}

export async function searchSeries(query: string, year?: number | null): Promise<TmdbSearchResult[]> {
  const r = await tmdb<{ results: TmdbTvHit[] }>('/search/tv', { query, first_air_date_year: year ?? undefined });
  return r.results.map((s) => ({
    id: s.id,
    title: s.name,
    year: yearOf(s.first_air_date),
    posterPath: s.poster_path,
    overview: s.overview,
  }));
}

/** Meilleur résultat : d'abord avec l'année, sinon sans. */
export async function findMovie(title: string, year: number | null) {
  let hits = await searchMovies(title, year);
  if (hits.length === 0 && year) hits = await searchMovies(title);
  return hits[0] ?? null;
}

export async function findSeries(title: string, year: number | null) {
  let hits = await searchSeries(title, year);
  if (hits.length === 0 && year) hits = await searchSeries(title);
  return hits[0] ?? null;
}

export interface MovieMetadata {
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  year: number | null;
  overview: string | null;
  tagline: string | null;
  releaseDate: string | null;
  runtime: number | null;
  genres: string[];
  rating: number | null;
  posterPath: string | null;
  backdropPath: string | null;
}

export async function movieDetails(id: number): Promise<MovieMetadata> {
  const m = await tmdb<{
    id: number;
    title: string;
    original_title: string;
    overview: string;
    tagline: string;
    release_date: string;
    runtime: number | null;
    genres: { name: string }[];
    vote_average: number;
    poster_path: string | null;
    backdrop_path: string | null;
  }>(`/movie/${id}`);
  return {
    tmdbId: m.id,
    title: m.title,
    originalTitle: m.original_title !== m.title ? m.original_title : null,
    year: yearOf(m.release_date),
    overview: m.overview || null,
    tagline: m.tagline || null,
    releaseDate: m.release_date || null,
    runtime: m.runtime || null,
    genres: m.genres.map((g) => g.name),
    rating: m.vote_average || null,
    posterPath: m.poster_path,
    backdropPath: m.backdrop_path,
  };
}

export interface SeriesMetadata {
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  year: number | null;
  overview: string | null;
  firstAirDate: string | null;
  genres: string[];
  rating: number | null;
  posterPath: string | null;
  backdropPath: string | null;
}

export async function seriesDetails(id: number): Promise<SeriesMetadata> {
  const s = await tmdb<{
    id: number;
    name: string;
    original_name: string;
    overview: string;
    first_air_date: string;
    genres: { name: string }[];
    vote_average: number;
    poster_path: string | null;
    backdrop_path: string | null;
  }>(`/tv/${id}`);
  return {
    tmdbId: s.id,
    title: s.name,
    originalTitle: s.original_name !== s.name ? s.original_name : null,
    year: yearOf(s.first_air_date),
    overview: s.overview || null,
    firstAirDate: s.first_air_date || null,
    genres: s.genres.map((g) => g.name),
    rating: s.vote_average || null,
    posterPath: s.poster_path,
    backdropPath: s.backdrop_path,
  };
}

export interface EpisodeMetadata {
  episodeNumber: number;
  title: string | null;
  overview: string | null;
  stillPath: string | null;
  airDate: string | null;
  runtime: number | null;
}

export async function seasonEpisodes(seriesId: number, season: number): Promise<EpisodeMetadata[]> {
  try {
    const s = await tmdb<{
      episodes: {
        episode_number: number;
        name: string;
        overview: string;
        still_path: string | null;
        air_date: string | null;
        runtime: number | null;
      }[];
    }>(`/tv/${seriesId}/season/${season}`);
    return s.episodes.map((e) => ({
      episodeNumber: e.episode_number,
      title: e.name || null,
      overview: e.overview || null,
      stillPath: e.still_path,
      airDate: e.air_date,
      runtime: e.runtime,
    }));
  } catch (err) {
    logger.warn({ err, seriesId, season }, 'Saison introuvable sur TMDB');
    return [];
  }
}
