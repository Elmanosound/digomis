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
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export const env = {
  NODE_ENV,
  PORT: int(process.env.PORT, 4000),
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',

  DATABASE_URL:
    process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/digomis_auth',

  // Origines autorisées à appeler l'API avec le cookie de session (CORS)
  // et vers lesquelles la page de connexion peut rediriger après login.
  // Mettre ici l'URL de chaque application Digomis.
  ALLOWED_ORIGINS: list(
    process.env.ALLOWED_ORIGINS ||
      'http://localhost:4010,http://localhost:4100,http://localhost:4110',
  ),

  ACCESS_TOKEN_TTL: process.env.ACCESS_TOKEN_TTL || '15m',
  // Durée d'une session sans activité (prolongée à chaque rafraîchissement).
  SESSION_DAYS: int(process.env.SESSION_DAYS, 30),
  // true dès que l'accès se fait en HTTPS (Caddy…).
  COOKIE_SECURE: process.env.COOKIE_SECURE === 'true',

  // "first-user" : seul le premier compte (admin) peut s'inscrire seul,
  //               les suivants sont créés par un admin depuis le portail.
  // "open"      : inscription libre.
  REGISTRATION: process.env.REGISTRATION === 'open' ? 'open' : 'first-user',

  // Clés RSA de signature des jetons (générées au premier démarrage).
  KEYS_DIR: path.resolve(process.env.KEYS_DIR || 'data/keys'),

  JWT_ISSUER: 'digomis-auth',
  JWT_AUDIENCE: 'digomis',

  // Applications affichées sur le portail (laisser vide pour masquer).
  APPS: {
    videoclub: process.env.VIDEOCLUB_URL || '',
    music: process.env.MUSIC_STATION_URL || '',
    cloud: process.env.CLOUD_URL || '',
  },

  CLIENT_DIST_PATH: process.env.CLIENT_DIST_PATH || undefined,
};
