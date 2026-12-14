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
  /** child : ne voit que les films et séries autorisés. */
  role: 'admin' | 'member' | 'child';
}

export interface Library {
  id: string;
  name: string;
  path: string;
  type: LibraryType;
  createdAt: string;
  lastScanAt: string | null;
  movieCount: number;
  seriesCount: number;
  unmatchedCount: number;
  /** Vidéos à classer à la main (bibliothèques de séries). */
  unsortedCount: number;
  /** Fichiers retirés à la main, ignorés par les scans. */
  ignoredCount: number;
  /** Dossiers que les scans ne parcourent pas (chemins relatifs à la bibliothèque). */
  excluded: { id: string; folder: string }[];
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
  /** Visible par les comptes enfants. */
  kidsAllowed: boolean;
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
  /** Dans « Ma liste » de l'utilisateur. */
  inList: boolean;
  collections: { id: string; title: string }[];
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
  /** Visible par les comptes enfants. */
  kidsAllowed: boolean;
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
  /** Dans « Ma liste » de l'utilisateur. */
  inList: boolean;
}

/** Élément de « Ma liste ». */
export type ListItem = ({ kind: 'movie' } & MovieSummary) | ({ kind: 'series' } & SeriesSummary);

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
  /** Ajouts les plus récents d'abord. */
  myList: ListItem[];
  recentMovies: MovieSummary[];
  recentSeries: SeriesSummary[];
  collections: CollectionSummary[];
}

/** Films d'un même univers, regroupés par un administrateur. */
export interface CollectionSummary {
  id: string;
  title: string;
  movieCount: number;
  /** Affiches des premiers films (4 au plus). */
  posterPaths: string[];
  backdropPath: string | null;
}

export interface CollectionDetail extends CollectionSummary {
  overview: string | null;
  /** Dans l'ordre choisi. */
  movies: MovieSummary[];
}

/** Un fichier, quel que soit son classement actuel. */
export interface FileRef {
  kind: 'movie' | 'episode' | 'unsorted';
  id: string;
}

/** Fichier hors catalogue : à classer, ou retiré. */
export interface LibraryFile {
  id: string;
  fileName: string;
  /** Dossier, relatif à la bibliothèque. */
  folder: string;
  libraryName: string;
  fileSize: string;
}

/** Fichiers qui semblent être la même vidéo. */
export interface DuplicateGroup {
  key: string;
  title: string;
  /** same : même taille à l'octet près · version : même film ou épisode, fichiers différents */
  kind: 'same' | 'version';
  /** Du plus gros au plus petit. */
  files: (LibraryFile & FileRef)[];
}

export interface DuplicatesData {
  groups: DuplicateGroup[];
  /** Groupes masqués avec « Ce ne sont pas des doublons ». */
  keptCount: number;
}

/** Numérotation proposée avant de regrouper des fichiers en série. */
export interface SeriesPreview {
  title: string;
  items: (FileRef & { fileName: string; season: number; episode: number })[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Ce que le navigateur sait lire en plus du socle (H.264/VP9 + AAC/MP3/Opus). */
export interface ClientCaps {
  hevc?: boolean;
  av1?: boolean;
  ac3?: boolean;
  eac3?: boolean;
  mkv?: boolean;
}

/**
 * direct : le fichier est envoyé tel quel.
 * remux : l'image est gardée, seul le son (et l'emballage) est converti — peu de calcul.
 * transcode : l'image est recalculée en H.264.
 */
export type PlaybackMode = 'direct' | 'remux' | 'transcode';

export interface PlaybackRequest {
  caps?: ClientCaps;
  /** Index (ffprobe) de la piste audio voulue. */
  audio?: number | null;
  /** Index (ffprobe) d'un sous-titre image à incruster dans l'image. */
  burn?: number | null;
  /** Forcer la conversion (après un échec de la lecture directe). */
  force?: 'transcode';
}

export interface AudioTrackInfo {
  index: number;
  label: string;
  lang: string;
  codec: string;
  channels: number;
  default: boolean;
}

export interface PlaybackSubtitle {
  /** x<n> : fichier à côté de la vidéo · e<n> : piste texte intégrée · i<n> : piste image intégrée */
  id: string;
  label: string;
  lang: string;
  /** text : affiché par le lecteur · image : doit être incrusté (conversion) */
  type: 'text' | 'image';
  /** null pour les pistes image (pas de fichier WebVTT). */
  url: string | null;
  forced: boolean;
}

export interface PlaybackInfo {
  kind: MediaKind;
  id: string;
  title: string;
  subtitle: string | null;
  /** Mode choisi par le serveur pour ce navigateur. */
  mode: PlaybackMode;
  /** Pourquoi une conversion est faite (affiché dans le lecteur). */
  reasons: string[];
  /**
   * URL du flux. Hors lecture directe, ajouter &start=<secondes> pour démarrer
   * ailleurs qu'au début : le flux converti ne permet pas l'avance rapide.
   */
  streamUrl: string;
  /** URL qui donne le point de départ exact (image clé) avant un saut, en mode remux. */
  seekUrl: string | null;
  /** Durée réelle du fichier (null si ffprobe est absent). */
  duration: number | null;
  audioTracks: AudioTrackInfo[];
  /** Piste audio jouée (index ffprobe). */
  audio: number | null;
  /** Sous-titre image incrusté, le cas échéant. */
  burn: number | null;
  /** ffmpeg est-il installé sur le serveur ? */
  transcodingAvailable: boolean;
  subtitles: PlaybackSubtitle[];
  startPosition: number;
  backdropPath: string | null;
  backTo: string;
  next: { kind: MediaKind; id: string; title: string } | null;
}

export interface ScanStatus {
  running: boolean;
  phase: 'idle' | 'search' | 'files' | 'metadata';
  /** Dossiers parcourus pendant la recherche des fichiers. */
  folders: number;
  /** Fichiers trouvés pendant cette recherche. */
  found: number;
  /** Dossier en cours de lecture. */
  currentPath: string | null;
  /** Scans en attente de leur tour. */
  waiting: number;
  /** Arrêt demandé, en attente de la fin de la lecture en cours. */
  stopping: boolean;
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
