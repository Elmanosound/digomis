// Client HTTP de Music Station.
//
// Authentification : la session Digomis vit dans un cookie HttpOnly posé par
// Digomis Auth. Au démarrage (et dès qu'un jeton expire), on appelle
// POST {authUrl}/api/v1/auth/refresh pour obtenir un jeton d'accès court,
// qu'on envoie ensuite au serveur de Music Station. Sans session : direction
// la page de connexion Digomis, qui nous renverra ici une fois connecté.

import type { AppConfig, CurrentUser } from '@digomis-music/shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let config: AppConfig | null = null;
/** Dernière session, pour ouvrir l'appli hors connexion. */
export const SESSION_KEY = 'digomis-music-session';
let accessToken: string | null = null;
let refreshing: Promise<{ accessToken: string; user: CurrentUser }> | null = null;

export function getConfig(): AppConfig {
  if (!config) throw new Error('Configuration non chargée');
  return config;
}

/** Démarrage hors connexion : configuration de la dernière visite. */
export function restoreConfig(saved: AppConfig) {
  config = saved;
}

/** Comme fetch, mais une panne de réseau donne une erreur lisible, de statut 0. */
async function request(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ApiError(0, 'Pas de connexion au mini PC');
  }
}

export async function loadConfig(timeout: number): Promise<AppConfig> {
  const res = await request('/api/v1/config', { signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new ApiError(res.status, 'Serveur Music Station injoignable');
  config = (await res.json()) as AppConfig;
  return config;
}

/** Rafraîchit le jeton auprès de Digomis Auth (une seule requête à la fois). */
export function refreshSession() {
  if (!refreshing) {
    refreshing = (async () => {
      const res = await request(`${getConfig().authUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new ApiError(res.status, res.status === 401 ? 'Session expirée' : 'Digomis Auth ne répond pas, vérifiez qu’il est démarré');
      const data = (await res.json()) as { accessToken: string; user: CurrentUser };
      accessToken = data.accessToken;
      return data;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

/** Envoie le navigateur vers la page de connexion Digomis (retour ici ensuite). */
export function goToLogin() {
  const { authLoginUrl } = getConfig();
  window.location.href = `${authLoginUrl}?redirect=${encodeURIComponent(window.location.href)}`;
}

/** Comme goToLogin, mais interrompt aussi la requête en cours. */
export function redirectToLogin(): never {
  goToLogin();
  throw new ApiError(401, 'Redirection vers la connexion');
}

export async function logout() {
  await fetch(`${getConfig().authUrl}/api/v1/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {});
  accessToken = null;
  localStorage.removeItem(SESSION_KEY); // plus d'ouverture hors connexion sans s'être reconnecté
  goToLogin();
}

async function send(method: string, url: string, body?: unknown, keepalive = false): Promise<Response> {
  const blob = body instanceof Blob;
  return request(`/api/v1${url}`, {
    method,
    keepalive,
    headers: {
      ...(body !== undefined ? { 'Content-Type': blob ? body.type : 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: blob ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export async function api<T>(method: string, url: string, body?: unknown, opts: { keepalive?: boolean } = {}): Promise<T> {
  let res = await send(method, url, body, opts.keepalive);
  if (res.status === 401) {
    try {
      await refreshSession();
    } catch (err) {
      // Seule une session refusée demande une connexion ; une panne de réseau, non.
      if (err instanceof ApiError && err.status !== 401) throw err;
      redirectToLogin();
    }
    res = await send(method, url, body, opts.keepalive);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { message?: string }).message || `Erreur ${res.status}`);
  return data as T;
}

export const get = <T,>(url: string) => api<T>('GET', url);

// Jeton d'écoute partagé (12 h), renouvelé avant expiration.
let streamToken: { value: string; expires: number } | null = null;
export async function getStreamToken(force = false): Promise<string> {
  if (!force && streamToken && streamToken.expires - Date.now() > 10 * 60_000) return streamToken.value;
  const r = await api<{ token: string; expiresIn: number }>('POST', '/stream-token');
  streamToken = { value: r.token, expires: Date.now() + r.expiresIn * 1000 };
  return r.token;
}

// Pochettes changées pendant cette visite : une nouvelle adresse évite l'ancienne image en cache.
const changedCovers = new Map<string, number>();
export const coverChanged = (albumId: string) => changedCovers.set(albumId, Date.now());

/** URL de la pochette d'un album (servie et mise en cache par le serveur). */
export function coverUrl(albumId: string | null | undefined, hasCover = true) {
  if (!albumId || !hasCover) return null;
  const version = changedCovers.get(albumId);
  return `/api/v1/covers/${albumId}${version ? `?v=${version}` : ''}`;
}
