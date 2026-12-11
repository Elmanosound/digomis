// Types échangés entre le serveur et le client de Digomis Cloud.
// À importer uniquement avec `import type` : ce paquet n'est pas compilé.

export interface AppConfig {
  authUrl: string;
  authLoginUrl: string;
  portalUrl: string;
  /** Taille maximale d'un fichier envoyé, en octets (0 = illimitée). */
  maxUploadBytes: number;
}

export interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'admin' | 'member';
}

/** « me » = espace privé de l'utilisateur, « shared » = espace commun à la famille. */
export type SpaceId = 'me' | 'shared';

export interface SpaceInfo {
  id: SpaceId;
  name: string;
  usedBytes: number;
}

export interface StorageInfo {
  spaces: SpaceInfo[];
  /** Espace disque du mini PC (partition qui contient les fichiers). */
  disk: { totalBytes: number; freeBytes: number } | null;
}

export type EntryKind = 'folder' | 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'archive' | 'document' | 'other';

export interface FileEntry {
  name: string;
  /** Chemin dans l'espace, toujours avec des « / » et commençant par « / ». */
  path: string;
  isDir: boolean;
  size: number;
  modifiedAt: string;
  mime: string | null;
  kind: EntryKind;
}

export interface FolderListing {
  space: SpaceId;
  path: string;
  entries: FileEntry[];
}

export interface SearchHit extends FileEntry {
  space: SpaceId;
}

export interface TrashItem {
  id: string;
  name: string;
  space: SpaceId;
  originalPath: string;
  isDir: boolean;
  size: number;
  deletedAt: string;
}

export interface ShareLink {
  id: string;
  token: string;
  url: string;
  space: SpaceId;
  path: string;
  name: string;
  isDir: boolean;
  expiresAt: string | null;
  downloads: number;
  createdAt: string;
}

/** Ce que voit un visiteur qui ouvre un lien de partage (sans compte). */
export interface PublicShare {
  name: string;
  isDir: boolean;
  size: number;
  mime: string | null;
  kind: EntryKind;
  ownerName: string;
  expiresAt: string | null;
  /** Contenu du dossier partagé (premier niveau), si c'est un dossier. */
  entries: { name: string; isDir: boolean; size: number }[];
}
