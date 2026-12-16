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
  // Toute appli servie depuis la MÊME machine (même nom d'hôte, autre port)
  // est déjà autorisée automatiquement : ne lister ici que des origines
  // supplémentaires (ex. un domaine HTTPS différent).
  ALLOWED_ORIGINS: list(process.env.ALLOWED_ORIGINS),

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

  // Applications du portail. Par défaut, une appli activée est cherchée sur la
  // même machine que le portail, à son port (http://<hôte>:4100…). Une URL
  // explicite (VIDEOCLUB_URL…) remplace ce calcul et active l'appli.
  // httpsPort : port de l'appli en HTTPS, quand on passe par Tailscale
  // (scripts/remote-access.sh). Il doit différer du port local, déjà occupé.
  APPS_ENABLED: list(process.env.APPS_ENABLED ?? 'videoclub,music,cloud,family'),
  APPS: {
    videoclub: { url: process.env.VIDEOCLUB_URL || '', port: int(process.env.VIDEOCLUB_PORT, 4100), httpsPort: int(process.env.VIDEOCLUB_HTTPS_PORT, 8100) },
    cloud: { url: process.env.CLOUD_URL || '', port: int(process.env.CLOUD_PORT, 4200), httpsPort: int(process.env.CLOUD_HTTPS_PORT, 8200) },
    music: { url: process.env.MUSIC_STATION_URL || '', port: int(process.env.MUSIC_STATION_PORT, 4300), httpsPort: int(process.env.MUSIC_STATION_HTTPS_PORT, 8300) },
    family: { url: process.env.FAMILY_URL || '', port: int(process.env.FAMILY_PORT, 4400), httpsPort: int(process.env.FAMILY_HTTPS_PORT, 8400) },
  },

  // Secret partagé avec les autres applis de la machine pour envoyer des notifications
  // (POST /internal/notify). Vide : elles ne peuvent pas en envoyer.
  NOTIFY_SECRET: process.env.NOTIFY_SECRET || '',
  // Contact exigé par les services de notification (Apple…). Rien de personnel par défaut.
  VAPID_SUBJECT: process.env.VAPID_SUBJECT || 'mailto:digomis@example.com',

  CLIENT_DIST_PATH: process.env.CLIENT_DIST_PATH || undefined,
};
