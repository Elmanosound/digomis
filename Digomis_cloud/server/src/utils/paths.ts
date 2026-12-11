// Chemins « virtuels » (vus par l'utilisateur, ex. « /Photos/2024 ») et leur
// traduction sûre en chemins réels sur le disque. C'est la barrière qui empêche
// un utilisateur de sortir de son espace (« .. », chemins absolus…).
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env.js';
import { HttpError } from './errors.js';
import type { SpaceId } from '@digomis-cloud/shared';

// Caractères refusés dans un nom : séparateurs, caractères de contrôle et ceux
// interdits sous Windows (pour que les fichiers restent copiables partout).
const FORBIDDEN = /[\\/:*?"<>|\u0000-\u001f\u007f]/;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
/** Préfixe des fichiers temporaires d'envoi, masqués dans les listes. */
export const UPLOAD_TMP_PREFIX = '.digomis-upload-';

export function isValidName(name: string): boolean {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    Buffer.byteLength(name, 'utf8') <= 255 &&
    name !== '.' &&
    name !== '..' &&
    name.trim() === name &&
    !name.endsWith('.') &&
    !FORBIDDEN.test(name) &&
    !RESERVED.test(name) &&
    !name.startsWith(UPLOAD_TMP_PREFIX)
  );
}

export function assertValidName(name: string): string {
  if (!isValidName(name)) throw new HttpError(400, `Nom invalide : « ${name} »`);
  return name;
}

/**
 * Normalise un chemin virtuel : « Photos//2024/ » → « /Photos/2024 ».
 * Refuse tout segment invalide (« .. », caractères interdits…).
 */
export function normalizeVirtual(input: unknown): string {
  if (typeof input !== 'string') return '/';
  const parts = input.split('/').filter((p) => p !== '');
  for (const p of parts) assertValidName(p);
  return '/' + parts.join('/');
}

export function parentOf(virtual: string): string {
  const parts = virtual.split('/').filter(Boolean);
  parts.pop();
  return '/' + parts.join('/');
}

export function baseName(virtual: string): string {
  return virtual.split('/').filter(Boolean).pop() ?? '';
}

export function joinVirtual(dir: string, name: string): string {
  return normalizeVirtual(`${dir}/${name}`);
}

export function isSpace(value: unknown): value is SpaceId {
  return value === 'me' || value === 'shared';
}

export function assertSpace(value: unknown): SpaceId {
  if (!isSpace(value)) throw new HttpError(400, 'Espace inconnu');
  return value;
}

/** Dossier racine réel d'un espace pour un utilisateur donné. */
export function spaceRoot(space: SpaceId, userId: string): string {
  if (space === 'shared') return path.join(env.STORAGE_DIR, 'shared');
  // L'id vient du jeton signé par Digomis Auth (UUID), on le vérifie quand même.
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new HttpError(400, 'Utilisateur invalide');
  return path.join(env.STORAGE_DIR, 'users', userId);
}

export const trashDir = () => path.join(env.STORAGE_DIR, '.trash');

/** Chemin réel d'un chemin virtuel, garanti à l'intérieur de l'espace. */
export function resolveInSpace(space: SpaceId, userId: string, virtual: string): string {
  const root = spaceRoot(space, userId);
  const abs = path.resolve(root, '.' + normalizeVirtual(virtual));
  const rel = path.relative(root, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new HttpError(400, 'Chemin hors de l’espace');
  return abs;
}

export async function ensureSpaceRoot(space: SpaceId, userId: string): Promise<string> {
  const root = spaceRoot(space, userId);
  await fs.mkdir(root, { recursive: true });
  return root;
}

/** « photo.jpg » déjà pris → « photo (1).jpg », « photo (2).jpg »… */
export async function uniqueName(dirAbs: string, name: string): Promise<string> {
  const ext = path.extname(name);
  const stem = ext && ext !== name ? name.slice(0, -ext.length) : name;
  const realExt = ext && ext !== name ? ext : '';
  let candidate = name;
  for (let i = 1; ; i++) {
    try {
      await fs.lstat(path.join(dirAbs, candidate));
      candidate = `${stem} (${i})${realExt}`;
    } catch {
      return candidate;
    }
  }
}
