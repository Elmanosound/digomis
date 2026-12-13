import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppConfig, CurrentUser } from '@digomis-music/shared';
import { ApiError, SESSION_KEY, goToLogin, loadConfig, refreshSession, restoreConfig } from './api';
import { hasDownloads, resumeDownloads } from './offline';
import { sendPlays } from './history';
import { Spinner } from '../components/Spinner';

interface Saved {
  user: CurrentUser;
  config: AppConfig;
}

interface Session extends Saved {
  isAdmin: boolean;
  /** Mini PC injoignable au démarrage : seuls les titres téléchargés sont disponibles. */
  offline: boolean;
  /** Mini PC de nouveau joignable, mais la session a expiré. */
  needsLogin: boolean;
  reconnect: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

function savedSession(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Omit<Session, 'reconnect'> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isOffline = useRef(false);
  const connecting = useRef<Promise<void> | null>(null);

  const connect = useCallback(() => {
    connecting.current ??= (async () => {
      const saved = savedSession();
      // De quoi ouvrir l'appli sans réseau ? Alors inutile d'attendre longtemps le serveur.
      const fallback = saved && (await hasDownloads()) ? saved : null;
      try {
        const config = await loadConfig(fallback ? 5_000 : 30_000);
        const { user } = await refreshSession();
        localStorage.setItem(SESSION_KEY, JSON.stringify({ user, config } satisfies Saved));
        isOffline.current = false;
        setSession({ user, config, isAdmin: user.role === 'admin', offline: false, needsLogin: false });
        void sendPlays(user.id);
        void resumeDownloads();
      } catch (err) {
        const expired = err instanceof ApiError && err.status === 401;
        if (expired && !isOffline.current) return goToLogin();
        if (!fallback) return setError((err as Error).message);
        if (!expired) restoreConfig(fallback.config);
        isOffline.current = true;
        setSession({ ...fallback, isAdmin: false, offline: true, needsLogin: expired });
      }
    })().finally(() => {
      connecting.current = null;
    });
    return connecting.current;
  }, []);

  useEffect(() => {
    void connect();
    // Retour du réseau, ou retour dans l'appli : on retente, et les téléchargements reprennent.
    const retry = () => {
      if (document.visibilityState !== 'visible') return;
      if (isOffline.current) void connect();
      else void resumeDownloads();
    };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [connect]);

  if (error) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-6 text-center">
        <div>
          <p className="text-lg font-semibold">Impossible de démarrer Music Station</p>
          <p className="mt-2 text-zinc-400">{error}</p>
          <p className="mt-2 text-sm text-zinc-500">Hors de la maison, Tailscale doit être activé sur cet appareil.</p>
          <button className="btn-secondary mt-6" onClick={() => window.location.reload()}>Réessayer</button>
        </div>
      </div>
    );
  }
  if (!session) return <Spinner fullscreen />;
  return <SessionContext.Provider value={{ ...session, reconnect: connect }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession doit être utilisé dans <SessionProvider>');
  return ctx;
}
