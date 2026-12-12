import type { Request } from 'express';
import { env } from '../config/env.js';
import { lanHost } from './lan.js';

/** Adresse à envoyer pour un lien de partage. */
export function shareUrl(req: Pick<Request, 'protocol' | 'get'>, token: string): string {
  if (env.PUBLIC_SHARE_URL) return `${env.PUBLIC_SHARE_URL}/s/${token}`;
  const url = new URL(`${req.protocol}://${req.get('host')}/s/${token}`);
  // Depuis l'appli de bureau, « localhost » ne marcherait que sur le mini PC.
  if (['localhost', '127.0.0.1'].includes(url.hostname)) url.hostname = lanHost() ?? url.hostname;
  return url.toString();
}
