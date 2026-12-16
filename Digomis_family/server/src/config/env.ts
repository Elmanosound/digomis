import 'dotenv/config';

const NODE_ENV = process.env.NODE_ENV || 'development';

function int(value: string | undefined, fallback: number): number {
  const n = parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
}

const trimSlash = (s: string) => s.replace(/\/+$/, '');

const AUTH_INTERNAL_DEFAULT = trimSlash(process.env.AUTH_URL || `http://localhost:${int(process.env.AUTH_PORT, 4000)}`);

export const env = {
  PORT: int(process.env.PORT, 4400),
  NODE_ENV,
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/digomis_family',

  // Origine du client Vite en dev (CORS). En production, le client est servi
  // par ce même serveur : vide = même origine, redirections relatives.
  CLIENT_URL: trimSlash(process.env.CLIENT_URL || (NODE_ENV === 'production' ? '' : 'http://localhost:4410')),
  // Optional override for the built React client directory.
  // If unset, app.ts derives it from the compiled file location.
  CLIENT_DIST_PATH: process.env.CLIENT_DIST_PATH || undefined,

  // ── Digomis Auth ─────────────────────────────────────────────
  // Par défaut, le navigateur trouve l'auth sur la MÊME machine que cette
  // appli, au port AUTH_PORT. AUTH_URL / AUTH_LOGIN_URL / PORTAL_URL ne
  // servent qu'à forcer une adresse (ex. en dev, portail Vite sur 4010).
  AUTH_PORT: int(process.env.AUTH_PORT, 4000),
  // En HTTPS (accès à distance par Tailscale), le portail est sur ce port-ci.
  AUTH_HTTPS_PORT: int(process.env.AUTH_HTTPS_PORT, 443),
  AUTH_URL: trimSlash(process.env.AUTH_URL || ''),
  AUTH_LOGIN_URL: trimSlash(process.env.AUTH_LOGIN_URL || ''),
  PORTAL_URL: trimSlash(process.env.PORTAL_URL || ''),
  // URL de l'auth vue par CE SERVEUR (pour lire la clé publique).
  AUTH_INTERNAL_URL: trimSlash(process.env.AUTH_INTERNAL_URL || AUTH_INTERNAL_DEFAULT),

  // Adresse à mettre dans les liens d'invitation créés depuis « localhost »
  // (appli de bureau). Vide = première adresse IPv4 du réseau local.
  PUBLIC_HOST: process.env.PUBLIC_HOST || '',

  // Secret commun avec Digomis Auth pour envoyer des notifications (vide : aucune).
  NOTIFY_SECRET: process.env.NOTIFY_SECRET || '',

  // Adresse HTTPS de Family par Tailscale (https://<nom>.ts.net:8400), écrite par les scripts
  // quand l'accès à distance est actif : les liens d'invitation l'utilisent toujours.
  REMOTE_URL: trimSlash(process.env.REMOTE_URL || ''),

  // ── E-mails d'invitation (facultatif) ───────────────────────────────────────
  // Boîte d'envoi : une adresse Gmail et son « mot de passe d'application », ou un autre SMTP.
  MAIL_USER: process.env.MAIL_USER || '',
  MAIL_PASSWORD: process.env.MAIL_PASSWORD || '',
  MAIL_HOST: process.env.MAIL_HOST || 'smtp.gmail.com',
  MAIL_PORT: int(process.env.MAIL_PORT, 465),
  MAIL_FROM_NAME: process.env.MAIL_FROM_NAME || 'Digomis Family',

  // ── Google Calendar OAuth (optional) ───────────────────────────────────────
  // Leave blank to disable Google Calendar integration entirely.
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:4400/api/v1/google/callback',

  // ── LM Studio chatbot (optional) ────────────────────────────────────────────
  // URL of the LM Studio server.
  LM_STUDIO_URL: process.env.LM_STUDIO_URL || 'http://localhost:1234',
  // Model ID to use. Leave blank to use whatever LM Studio has loaded.
  LM_STUDIO_MODEL: process.env.LM_STUDIO_MODEL || '',
};
