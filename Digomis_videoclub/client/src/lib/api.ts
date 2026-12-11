// Client HTTP du Videoclub.
//
// Authentification : la session Digomis vit dans un cookie HttpOnly posé par
// Digomis Auth. Au démarrage (et dès qu'un jeton expire), on appelle
// POST {authUrl}/api/v1/auth/refresh pour obtenir un jeton d'accès court,
// qu'on envoie ensuite au serveur du Videoclub. Sans session : direction
// la page de connexion Digomis, qui nous renverra ici une fois connecté.

import type { AppConfig, CurrentUser } from '@digomis-videoclub/shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let config: AppConfig | null = null;
let accessToken: string | null = null;
let refreshing: Promise<{ accessToken: string; user: CurrentUser }> | null = null;

export function getConfig(): AppConfig {
  if (!config) throw new Error('Configuration non chargée');
  return config;
}

export async function loadConfig(): Promise<AppConfig> {
  const res = await fetch('/api/v1/config');
  if (!res.ok) throw new ApiError(res.status, 'Serveur du Videoclub injoignable');
  config = (await res.json()) as AppConfig;
  return config;
}

/** Rafraîchit le jeton auprès de Digomis Auth (une seule requête à la fois). */
export function refreshSession() {
  if (!refreshing) {
    refreshing = (async () => {
      const res = await fetch(`${getConfig().authUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new ApiError(res.status, 'Session expirée');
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
  goToLogin();
}

async function send(method: string, url: string, body?: unknown, keepalive = false): Promise<Response> {
  return fetch(`/api/v1${url}`, {
    method,
    keepalive,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export async function api<T>(method: string, url: string, body?: unknown, opts: { keepalive?: boolean } = {}): Promise<T> {
  let res = await send(method, url, body, opts.keepalive);
  if (res.status === 401) {
    try {
      await refreshSession();
    } catch {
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

/** URL d'une image TMDB servie (et mise en cache) par le serveur du Videoclub. */
export function imageUrl(path: string | null | undefined, size: 'w185' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original' = 'w342') {
  return path ? `/api/v1/images/${size}${path}` : null;
}
