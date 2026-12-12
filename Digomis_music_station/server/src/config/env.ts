import 'dotenv/config';
import path from 'path';

const NODE_ENV = process.env.NODE_ENV || 'development';
export const isProd = NODE_ENV === 'production';

function int(value: string | undefined, fallback: number): number {
  const n = parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
}

function list(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const trimSlash = (s: string) => s.replace(/\/+$/, '');

export const env = {
  NODE_ENV,
  PORT: int(process.env.PORT, 4300),
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',

  DATABASE_URL:
    process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/digomis_music',

  // Origine du client Vite en dev (CORS). Inutile en production.
  CLIENT_URL: trimSlash(process.env.CLIENT_URL || 'http://localhost:4310'),

  // ── Digomis Auth ─────────────────────────────────────────────
  // Par défaut, l'auth est cherchée sur la même machine que Music Station
  // (même hôte que celui utilisé par le navigateur), au port AUTH_PORT.
  AUTH_PORT: int(process.env.AUTH_PORT, 4000),
  // En HTTPS (accès à distance par Tailscale), le portail est sur ce port-ci.
  AUTH_HTTPS_PORT: int(process.env.AUTH_HTTPS_PORT, 443),
  AUTH_URL: trimSlash(process.env.AUTH_URL || ''),
  AUTH_LOGIN_URL: trimSlash(process.env.AUTH_LOGIN_URL || ''),
  PORTAL_URL: trimSlash(process.env.PORTAL_URL || ''),
  AUTH_INTERNAL_URL: trimSlash(
    process.env.AUTH_INTERNAL_URL || process.env.AUTH_URL || `http://localhost:${int(process.env.AUTH_PORT, 4000)}`,
  ),

  // ── Musique ──────────────────────────────────────────────────
  // Dossiers racine que l'admin a le droit d'indexer (vide = aucun filtre).
  MEDIA_ROOTS: list(process.env.MEDIA_ROOTS).map((p) => path.resolve(p)),
  SCAN_INTERVAL_HOURS: int(process.env.SCAN_INTERVAL_HOURS, 6),
  // Cache des pochettes extraites des fichiers.
  DATA_DIR: path.resolve(process.env.DATA_DIR || 'data'),
  STREAM_SECRET: process.env.STREAM_SECRET || '',

  CLIENT_DIST_PATH: process.env.CLIENT_DIST_PATH || undefined,
};
