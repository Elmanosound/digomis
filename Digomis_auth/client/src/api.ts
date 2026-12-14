// Petit client HTTP du portail. Le jeton d'accès reste en mémoire ;
// la session longue durée est dans le cookie HttpOnly posé par le serveur.

export type Role = 'admin' | 'member' | 'child';

export const ROLE_LABELS: Record<Role, string> = { admin: 'Administrateur', member: 'Membre', child: 'Enfant' };

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let accessToken: string | null = null;
export const setAccessToken = (t: string | null) => {
  accessToken = t;
};

async function raw<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/v1${url}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.message || `Erreur ${res.status}`);
  return data as T;
}

/** Requête authentifiée : en cas de 401, rafraîchit le jeton une fois puis réessaie. */
export async function api<T>(method: string, url: string, body?: unknown): Promise<T> {
  try {
    return await raw<T>(method, url, body);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && !url.startsWith('/auth/')) {
      const { accessToken: t } = await raw<AuthResponse>('POST', '/auth/refresh');
      setAccessToken(t);
      return raw<T>(method, url, body);
    }
    throw err;
  }
}

export const authApi = {
  status: () =>
    raw<{ hasUsers: boolean; registrationOpen: boolean; allowedRedirectOrigins: string[] }>(
      'GET',
      '/auth/status',
    ),
  login: (email: string, password: string) =>
    raw<AuthResponse>('POST', '/auth/login', { email, password }),
  register: (data: { email: string; password: string; firstName: string; lastName: string }) =>
    raw<AuthResponse>('POST', '/auth/register', data),
  refresh: () => raw<AuthResponse>('POST', '/auth/refresh'),
  logout: () => raw<void>('POST', '/auth/logout'),
};
