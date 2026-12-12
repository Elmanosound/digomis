import type { Request } from 'express';
import { env } from '../config/env.js';

/**
 * Adresse de Digomis Auth vue par le navigateur : même machine que celle de la
 * requête. À distance (HTTPS), Tailscale publie le portail sur un autre port.
 */
export function browserAuthUrl(req: Pick<Request, 'protocol' | 'hostname'>): string {
  if (env.AUTH_URL) return env.AUTH_URL;
  const port = req.protocol === 'https' ? env.AUTH_HTTPS_PORT : env.AUTH_PORT;
  // .origin retire le port quand c'est celui par défaut (443 en HTTPS).
  return new URL(`${req.protocol}://${req.hostname}:${port}`).origin;
}
