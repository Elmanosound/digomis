import 'dotenv/config';
import path from 'path';

const NODE_ENV = process.env.NODE_ENV || 'development';
export const isProd = NODE_ENV === 'production';

function int(value: string | undefined, fallback: number): number {
  const n = parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
}

const trimSlash = (s: string) => s.replace(/\/+$/, '');

export const env = {
  NODE_ENV,
  PORT: int(process.env.PORT, 4200),
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',

  DATABASE_URL:
    process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/digomis_cloud',

  // Origine du client Vite en dev (CORS). Inutile en production.
  CLIENT_URL: trimSlash(process.env.CLIENT_URL || 'http://localhost:4210'),

  // ── Digomis Auth ─────────────────────────────────────────────
  AUTH_PORT: int(process.env.AUTH_PORT, 4000),
  // En HTTPS (accès à distance par Tailscale), le portail est sur ce port-ci.
  AUTH_HTTPS_PORT: int(process.env.AUTH_HTTPS_PORT, 443),
  AUTH_URL: trimSlash(process.env.AUTH_URL || ''),
  AUTH_LOGIN_URL: trimSlash(process.env.AUTH_LOGIN_URL || ''),
  PORTAL_URL: trimSlash(process.env.PORTAL_URL || ''),
  AUTH_INTERNAL_URL: trimSlash(
    process.env.AUTH_INTERNAL_URL || process.env.AUTH_URL || `http://localhost:${int(process.env.AUTH_PORT, 4000)}`,
  ),

  // ── Liens de partage ─────────────────────────────────────────
  // Adresse publique (Internet) des liens, si scripts/remote-access.sh les a
  // ouverts : https://<nom>.ts.net:8443. Vide = adresse utilisée par le navigateur.
  PUBLIC_SHARE_URL: trimSlash(process.env.PUBLIC_SHARE_URL || ''),
  // Adresse à mettre dans les liens créés depuis « localhost » (appli de bureau).
  // Vide = première adresse IPv4 du réseau local.
  PUBLIC_HOST: process.env.PUBLIC_HOST || '',

  // ── Stockage ─────────────────────────────────────────────────
  // Dossier où sont rangés les fichiers :
  //   <STORAGE_DIR>/users/<id>/…  espaces privés
  //   <STORAGE_DIR>/shared/…      espace partagé
  //   <STORAGE_DIR>/.trash/…      corbeille
  // Idéalement sur le gros disque du mini PC (ex. /mnt/media/Digomis Cloud).
  STORAGE_DIR: path.resolve(process.env.STORAGE_DIR || 'data/storage'),
  // Cache des miniatures (régénérables).
  CACHE_DIR: path.resolve(process.env.CACHE_DIR || 'data/cache'),
  // Taille maximale d'un fichier envoyé, en Mo (0 = illimitée).
  MAX_UPLOAD_MB: int(process.env.MAX_UPLOAD_MB, 0),
  // Durée de conservation dans la corbeille, en jours.
  TRASH_DAYS: int(process.env.TRASH_DAYS, 30),
  FILE_SECRET: process.env.FILE_SECRET || '',

  CLIENT_DIST_PATH: process.env.CLIENT_DIST_PATH || undefined,
};
