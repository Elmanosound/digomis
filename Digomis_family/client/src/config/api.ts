import axios from 'axios';
import { getAccessToken, goToLogin, refreshSession, SessionError } from './session';

const api = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
});

const isPublic = (url = '') => /^\/families\/invitations\/[^/]+$/.test(url);

/** Plus de session : on part se connecter. Serveur injoignable : on laisse l'erreur remonter. */
function handleSessionError(error: unknown): never {
  if (error instanceof SessionError && error.loggedOut) goToLogin();
  throw error;
}

api.interceptors.request.use(async (config) => {
  if (isPublic(config.url)) return config;
  const token = await getAccessToken().catch(handleSessionError);
  config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Jeton refusé malgré tout (clé de signature changée, horloge décalée…) : un seul nouvel essai.
api.interceptors.response.use(undefined, async (error) => {
  const original = error.config;
  if (error.response?.status === 401 && original && !original._retry) {
    original._retry = true;
    await refreshSession().catch(handleSessionError);
    return api(original);
  }
  return Promise.reject(error);
});

export default api;
