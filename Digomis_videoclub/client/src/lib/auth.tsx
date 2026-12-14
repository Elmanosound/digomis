import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AppConfig, CurrentUser } from '@digomis-videoclub/shared';
import { goToLogin, loadConfig, refreshSession } from './api';
import { Spinner } from '../components/Spinner';

interface Session {
  user: CurrentUser;
  config: AppConfig;
  isAdmin: boolean;
  /** Compte enfant : le serveur ne lui montre que ce qui est autorisé. */
  isChild: boolean;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      let config: AppConfig;
      try {
        config = await loadConfig();
      } catch (err) {
        setError((err as Error).message);
        return;
      }
      try {
        const { user } = await refreshSession();
        setSession({ user, config, isAdmin: user.role === 'admin', isChild: user.role === 'child' });
      } catch (err) {
        // 401 → pas (ou plus) de session : on part se connecter.
        // Autre erreur → l'auth est injoignable, on l'affiche.
        if ((err as { status?: number }).status === 401) return goToLogin();
        setError(`Digomis Auth injoignable (${config.authUrl}). Vérifiez qu'il est démarré.`);
      }
    })();
  }, []);

  if (error) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-6 text-center">
        <div>
          <p className="text-lg font-semibold">Impossible de démarrer le Videoclub</p>
          <p className="mt-2 text-zinc-400">{error}</p>
          <button className="btn-secondary mt-6" onClick={() => window.location.reload()}>Réessayer</button>
        </div>
      </div>
    );
  }
  if (!session) return <Spinner fullscreen />;
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession doit être utilisé dans <SessionProvider>');
  return ctx;
}
