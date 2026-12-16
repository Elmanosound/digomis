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

const AUTH_INTERNAL_DEFAULT = trimSlash(process.env.AUTH_URL || `http://localhost:${int(process.env.AUTH_PORT, 4000)}`);

export const env = {
  NODE_ENV,
  PORT: int(process.env.PORT, 4100),
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',

  DATABASE_URL:
    process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/digomis_videoclub',

  // Origine du client en dev (Vite) pour le CORS. En prod, le client est
  // servi par ce même serveur : la valeur n'a alors plus d'importance.
  CLIENT_URL: trimSlash(process.env.CLIENT_URL || 'http://localhost:4110'),

  // ── Digomis Auth ─────────────────────────────────────────────
  // Par défaut, le navigateur trouve l'auth sur la MÊME machine que le
  // Videoclub, au port AUTH_PORT : http://<hôte utilisé>:4000. Ça marche
  // aussi bien via « localhost » (appli de bureau) que via l'IP du mini PC.
  // AUTH_URL / AUTH_LOGIN_URL / PORTAL_URL ne servent qu'à forcer une adresse
  // (ex. en dev, où le portail tourne sous Vite sur 4010).
  AUTH_PORT: int(process.env.AUTH_PORT, 4000),
  // En HTTPS (accès à distance par Tailscale), le portail est sur ce port-ci.
  AUTH_HTTPS_PORT: int(process.env.AUTH_HTTPS_PORT, 443),
  AUTH_URL: trimSlash(process.env.AUTH_URL || ''),
  AUTH_LOGIN_URL: trimSlash(process.env.AUTH_LOGIN_URL || ''),
  PORTAL_URL: trimSlash(process.env.PORTAL_URL || ''),
  // URL de l'auth vue par CE SERVEUR (pour lire la clé publique).
  AUTH_INTERNAL_URL: trimSlash(process.env.AUTH_INTERNAL_URL || AUTH_INTERNAL_DEFAULT),

  // ── TMDB (affiches, résumés) ─────────────────────────────────
  // Une des deux suffit : clé API v3 ou jeton de lecture v4.
  TMDB_API_KEY: process.env.TMDB_API_KEY || '',
  TMDB_READ_TOKEN: process.env.TMDB_READ_TOKEN || '',
  TMDB_LANGUAGE: process.env.TMDB_LANGUAGE || 'fr-FR',

  // ── Médias ───────────────────────────────────────────────────
  // Dossiers racine que l'admin a le droit d'indexer (vide = aucun filtre).
  // Ex. sur le NAS : /mnt/media  — en Docker : /media
  MEDIA_ROOTS: list(process.env.MEDIA_ROOTS).map((p) => path.resolve(p)),
  // Rescan automatique de toutes les bibliothèques (0 = désactivé).
  SCAN_INTERVAL_HOURS: int(process.env.SCAN_INTERVAL_HOURS, 6),
  // Cache des affiches téléchargées, etc.
  DATA_DIR: path.resolve(process.env.DATA_DIR || 'data'),

  // Secret des liens de lecture signés. Facultatif : s'il est vide, un secret
  // aléatoire est généré à chaque démarrage (les lectures en cours devront
  // simplement être relancées après un redémarrage).
  STREAM_SECRET: process.env.STREAM_SECRET || '',
  // Secret commun avec Digomis Auth pour envoyer des notifications (vide : aucune).
  NOTIFY_SECRET: process.env.NOTIFY_SECRET || '',

  CLIENT_DIST_PATH: process.env.CLIENT_DIST_PATH || undefined,

  // ── Conversion à la volée (ffmpeg) ───────────────────────────
  // Pour les fichiers que le navigateur ne sait pas lire (MKV avec son DTS/AC3,
  // HEVC, AVI…). Sans ffmpeg installé, seule la lecture directe est possible.
  FFMPEG_PATH: process.env.FFMPEG_PATH || 'ffmpeg',
  FFPROBE_PATH: process.env.FFPROBE_PATH || 'ffprobe',
  // auto : utilise la puce graphique (VAAPI, Intel/AMD sous Linux) si elle
  // fonctionne, sinon le processeur. vaapi | none pour forcer.
  TRANSCODE_HWACCEL: (process.env.TRANSCODE_HWACCEL || 'auto') as 'auto' | 'vaapi' | 'none',
  VAAPI_DEVICE: process.env.VAAPI_DEVICE || '/dev/dri/renderD128',
  // Préréglage x264 (processeur) : ultrafast … veryfast … medium. Plus rapide = moins de calcul.
  TRANSCODE_PRESET: process.env.TRANSCODE_PRESET || 'veryfast',
  // Hauteur maximale de l'image convertie (1080 = Full HD, 720 pour un petit processeur).
  TRANSCODE_MAX_HEIGHT: int(process.env.TRANSCODE_MAX_HEIGHT, 1080),
  // Conversions simultanées au maximum (toute la famille confondue).
  TRANSCODE_MAX_JOBS: int(process.env.TRANSCODE_MAX_JOBS, 3),
};

export const tmdbEnabled = Boolean(env.TMDB_API_KEY || env.TMDB_READ_TOKEN);
