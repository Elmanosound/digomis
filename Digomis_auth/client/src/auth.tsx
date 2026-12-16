import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { authApi, setAccessToken, type AuthResponse, type User } from './api';
import { disablePush } from './push';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  allowedRedirectOrigins: string[];
  registrationOpen: boolean;
  signIn: (res: AuthResponse) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [allowedRedirectOrigins, setOrigins] = useState<string[]>([]);
  const [registrationOpen, setRegistrationOpen] = useState(false);

  useEffect(() => {
    // Au chargement : statut public + tentative de reprise de session via le cookie.
    Promise.all([
      authApi.status().then((s) => {
        setOrigins(s.allowedRedirectOrigins);
        setRegistrationOpen(s.registrationOpen);
      }),
      authApi
        .refresh()
        .then((res) => {
          setAccessToken(res.accessToken);
          setUser(res.user);
        })
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  const signIn = useCallback((res: AuthResponse) => {
    setAccessToken(res.accessToken);
    setUser(res.user);
  }, []);

  const signOut = useCallback(async () => {
    // Un appareil partagé ne doit plus recevoir les notifications de ce compte.
    await disablePush().catch(() => {});
    await authApi.logout().catch(() => {});
    setAccessToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, allowedRedirectOrigins, registrationOpen, signIn, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}

/**
 * Renvoie l'URL de retour (?redirect=…) seulement si elle pointe vers une appli
 * Digomis : même machine que le portail (autre port), ou origine listée dans
 * ALLOWED_ORIGINS. Évite de servir de redirection ouverte.
 */
export function safeRedirect(search: string, allowed: string[]): string | null {
  const target = new URLSearchParams(search).get('redirect');
  if (!target) return null;
  try {
    const url = new URL(target);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const sameHost = url.hostname === window.location.hostname;
    return sameHost || allowed.includes(url.origin) ? url.toString() : null;
  } catch {
    return null;
  }
}
