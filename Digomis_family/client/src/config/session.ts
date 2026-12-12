// Session Digomis.
//
// La session vit dans un cookie HttpOnly posé par Digomis Auth. Au démarrage
// (et dès que le jeton expire), on appelle POST {authUrl}/api/v1/auth/refresh
// pour obtenir un jeton d'accès court, gardé en mémoire seulement. Sans
// session : direction la page de connexion Digomis, qui nous renverra ici.
import type { AppConfig } from '@digomis-family/shared';

export class SessionError extends Error {
  constructor(
    message: string,
    /** true : pas (ou plus) connecté ; false : serveur injoignable. */
    public loggedOut: boolean,
  ) {
    super(message);
  }
}

let config: AppConfig | null = null;
let accessToken: string | null = null;
let refreshing: Promise<string> | null = null;

export async function loadConfig(): Promise<AppConfig> {
  if (config) return config;
  const res = await fetch('/api/v1/config').catch(() => null);
  if (!res?.ok) throw new SessionError('Le serveur de Digomis Family ne répond pas.', false);
  config = (await res.json()) as AppConfig;
  return config;
}

export const portalUrl = () => config?.portalUrl ?? '/';

/**
 * Adresse de cette appli pour un lien à envoyer. Depuis l'appli de bureau,
 * « localhost » ne marcherait que sur le mini PC : on met son adresse réseau.
 */
export function shareableOrigin(): string {
  const url = new URL(window.location.origin);
  if (config?.lanHost && ['localhost', '127.0.0.1'].includes(url.hostname)) url.hostname = config.lanHost;
  return url.origin;
}

/** Demande un nouveau jeton à Digomis Auth (une seule requête à la fois). */
export function refreshSession(): Promise<string> {
  refreshing ??= (async () => {
    const { authUrl } = await loadConfig();
    const res = await fetch(`${authUrl}/api/v1/auth/refresh`, { method: 'POST', credentials: 'include' }).catch(() => null);
    if (!res) throw new SessionError(`Digomis Auth ne répond pas (${authUrl}).`, false);
    if (res.status === 401) throw new SessionError('Session expirée', true);
    if (!res.ok) throw new SessionError(`Digomis Auth a répondu par une erreur (${res.status}).`, false);
    accessToken = ((await res.json()) as { accessToken: string }).accessToken;
    return accessToken;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

function expiresSoon(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { exp: number };
    return payload.exp * 1000 - Date.now() < 30_000;
  } catch {
    return true;
  }
}

/** Jeton valable au moins 30 s, renouvelé si besoin. */
export async function getAccessToken(): Promise<string> {
  return accessToken && !expiresSoon(accessToken) ? accessToken : refreshSession();
}

/** Envoie vers la page de connexion Digomis (retour à la page actuelle ensuite). */
export function goToLogin() {
  if (!config) return;
  window.location.href = `${config.authLoginUrl}?redirect=${encodeURIComponent(window.location.href)}`;
}

/** Ferme la session Digomis (donc de toutes les applis). */
export async function endSession() {
  accessToken = null;
  const { authUrl } = await loadConfig();
  await fetch(`${authUrl}/api/v1/auth/logout`, { method: 'POST', credentials: 'include' });
}
