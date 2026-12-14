import path from 'path';
import { env } from '../config/env.js';

/** Vrai si le chemin est autorisé par MEDIA_ROOTS (ou si aucune racine n'est définie). */
export function isAllowedMediaPath(p: string): boolean {
  if (env.MEDIA_ROOTS.length === 0) return true;
  const resolved = path.resolve(p);
  return env.MEDIA_ROOTS.some((root) => isInside(root, resolved));
}

/** Vrai si `p` est le dossier `dir` ou se trouve dedans. */
export function isInside(dir: string, p: string): boolean {
  const rel = path.relative(dir, p);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}
