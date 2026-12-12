import type { Request } from 'express';
import { env } from '../config/env.js';

/**
 * Une origine est de confiance si elle est listée dans ALLOWED_ORIGINS, ou si
 * elle désigne la même machine que celle qui sert l'auth (même nom d'hôte,
 * port différent). Ainsi le mini PC fonctionne sans réglage, qu'on y accède
 * par « localhost » (appli de bureau), par son IP ou par son nom réseau.
 */
export function isTrustedOrigin(origin: string | undefined, req: Request): boolean {
  if (!origin) return false;
  const normalized = origin.replace(/\/$/, '');
  if (env.ALLOWED_ORIGINS.includes(normalized)) return true;
  try {
    const url = new URL(normalized);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname === req.hostname;
  } catch {
    return false;
  }
}

/** URL d'une appli Digomis sur la même machine que la requête (en HTTPS : accès à distance). */
export function sameHostUrl(req: Pick<Request, 'protocol' | 'hostname'>, app: { port: number; httpsPort: number }): string {
  return `${req.protocol}://${req.hostname}:${req.protocol === 'https' ? app.httpsPort : app.port}`;
}
