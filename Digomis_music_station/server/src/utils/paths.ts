import path from 'path';
import { env } from '../config/env.js';

/** Vrai si le chemin est autorisé par MEDIA_ROOTS (ou si aucune racine n'est définie). */
export function isAllowedMediaPath(p: string): boolean {
  if (env.MEDIA_ROOTS.length === 0) return true;
  const resolved = path.resolve(p);
  return env.MEDIA_ROOTS.some((root) => {
    const rel = path.relative(root, resolved);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  });
}
