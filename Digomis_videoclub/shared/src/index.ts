// Types échangés entre le serveur et le client du Videoclub.
// À importer uniquement avec `import type` : ce paquet n'est pas compilé.

export type LibraryType = 'movies' | 'series';
export type MediaKind = 'movie' | 'episode';

export interface AppConfig {
  /** URL de l'API Digomis Auth, vue depuis le navigateur. */
  authUrl: string;
  /** Page de connexion Digomis (on y ajoute ?redirect=…). */
  authLoginUrl: string;
  /** URL du portail Digomis (liste des applis). */
  portalUrl: string;
  tmdbEnabled: boolean;
}

export interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'admin' | 'member';
}

export interface Library {
  id: string;
  name: string;
  path: string;
  type: LibraryType;
  createdAt: string;
  lastScanAt: string | null;
  itemCount: number;
  unmatchedCount: number;
}

export interface Progress {
  position: number;
  duration: number;
  completed: boolean;
  updatedAt: string;
}

export interface MovieSummary {
  id: string;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  rating: number | null;
  genres: string[];
  matched: boolean;
  addedAt: string;
  progress: Progress | null;
}

export interface SubtitleTrack {
  index: number;
  label: string;
  lang: string;
}

export interface MovieDetail extends MovieSummary {
  originalTitle: string | null;
  overview: string | null;
  tagline: string | null;
  releaseDate: string | null;
  runtime: number | null;
  tmdbId: number | null;
  fileName: string;
  fileSize: string;
  subtitles: SubtitleTrack[];
}

export interface SeriesSummary {
  id: string;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  rating: number | null;
  genres: string[];
  matched: boolean;
  addedAt: string;
  episodeCount: number;
  seasonCount: number;
}

export interface Episode {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string | null;
  overview: string | null;
  stillPath: string | null;
  airDate: string | null;
  runtime: number | null;
  fileName: string;
  progress: Progress | null;
}

export interface SeriesDetail extends SeriesSummary {
  originalTitle: string | null;
  overview: string | null;
  firstAirDate: string | null;
  tmdbId: number | null;
  seasons: { seasonNumber: number; episodes: Episode[] }[];
  /** Prochain épisode à regarder pour cet utilisateur. */
  nextUp: { id: string; seasonNumber: number; episodeNumber: number; title: string | null } | null;
}

export interface ContinueItem {
  kind: MediaKind;
  id: string;
  title: string;
  subtitle: string | null;
  imagePath: string | null;
  posterPath: string | null;
  progress: Progress;
}

export interface HomeData {
  featured: MovieDetail | null;
  continueWatching: ContinueItem[];
  recentMovies: MovieSummary[];
  recentSeries: SeriesSummary[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PlaybackInfo {
  kind: MediaKind;
  id: string;
  title: string;
  subtitle: string | null;
  streamUrl: string;
  subtitles: (SubtitleTrack & { url: string })[];
  startPosition: number;
  backdropPath: string | null;
  backTo: string;
  next: { kind: MediaKind; id: string; title: string } | null;
}

export interface ScanStatus {
  running: boolean;
  phase: 'idle' | 'files' | 'metadata';
  libraryId: string | null;
  libraryName: string | null;
  processed: number;
  total: number;
  added: number;
  removed: number;
  errors: string[];
  startedAt: string | null;
  finishedAt: string | null;
}

export interface TmdbSearchResult {
  id: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  overview: string;
}

export interface BrowseResult {
  path: string | null;
  parent: string | null;
  dirs: { name: string; path: string }[];
}
