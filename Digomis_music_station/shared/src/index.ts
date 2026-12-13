// Types échangés entre le serveur et le client de Music Station.
// À importer uniquement avec `import type` : ce paquet n'est pas compilé.

export interface AppConfig {
  authUrl: string;
  authLoginUrl: string;
  portalUrl: string;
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
  createdAt: string;
  lastScanAt: string | null;
  trackCount: number;
  /** Fichiers retirés du catalogue à la main, ignorés par les scans. */
  ignoredCount: number;
}

/** Fichier retiré du catalogue. */
export interface LibraryFile {
  id: string;
  fileName: string;
  /** Dossier relatif à la bibliothèque. */
  folder: string;
  libraryName: string;
  fileSize: string;
}

/** Infos modifiables d'un titre (admins). */
export interface TrackInfo {
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  trackNumber: number | null;
  discNumber: number | null;
}

export interface TrackInfoDetail extends TrackInfo {
  fileName: string;
  /** Vrai si au moins une info a été corrigée ici. */
  edited: boolean;
}

export interface ArtistSummary {
  id: string;
  name: string;
  albumCount: number;
  /** Pochette d'un de ses albums, pour illustrer l'artiste. */
  coverAlbumId: string | null;
}

export interface AlbumSummary {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  year: number | null;
  hasCover: boolean;
  trackCount: number;
}

export interface Track {
  id: string;
  title: string;
  albumId: string;
  albumTitle: string;
  artistId: string;
  /** Artiste du morceau (peut différer de l'artiste de l'album : featuring, compilations). */
  artistName: string;
  trackNumber: number | null;
  discNumber: number | null;
  duration: number;
  format: string;
  /** Taille du fichier, en octets. */
  fileSize: number;
  hasCover: boolean;
  favorite: boolean;
}

export interface AlbumDetail extends AlbumSummary {
  genre: string | null;
  duration: number;
  tracks: Track[];
}

export interface ArtistDetail {
  id: string;
  name: string;
  albums: AlbumSummary[];
  topTracks: Track[];
}

export interface HomeData {
  recentlyPlayed: AlbumSummary[];
  recentlyAdded: AlbumSummary[];
  discover: AlbumSummary[];
  stats: { tracks: number; albums: number; artists: number };
}

export interface SearchResult {
  artists: ArtistSummary[];
  albums: AlbumSummary[];
  tracks: Track[];
}

export interface PlaylistSummary {
  id: string;
  name: string;
  trackCount: number;
  duration: number;
  /** Jusqu'à 4 albums pour composer la vignette. */
  coverAlbumIds: string[];
  updatedAt: string;
}

export interface PlaylistDetail extends PlaylistSummary {
  /** Les entrées gardent leur id propre : un même titre peut figurer deux fois. */
  entries: { entryId: string; track: Track }[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ScanStatus {
  running: boolean;
  phase: 'idle' | 'search' | 'files';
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
  libraryName: string | null;
  processed: number;
  total: number;
  added: number;
  updated: number;
  removed: number;
  errors: string[];
  startedAt: string | null;
  finishedAt: string | null;
}

export interface BrowseResult {
  path: string | null;
  parent: string | null;
  dirs: { name: string; path: string }[];
}
