import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Music, RefreshCw, WifiOff } from 'lucide-react';
import clsx from 'clsx';
import { goToLogin } from '../lib/api';
import { useSession } from '../lib/auth';
import { PlayerBar } from './PlayerBar';

/** Appli réduite aux titres téléchargés, quand le mini PC est injoignable. */
export function OfflineLayout() {
  const { reconnect, needsLogin } = useSession();
  const [busy, setBusy] = useState(false);
  async function retry() {
    if (needsLogin) return goToLogin();
    setBusy(true);
    await reconnect();
    setBusy(false);
  }
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-[env(safe-area-inset-top)]">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-zinc-800 bg-zinc-950/95 px-4 py-2 backdrop-blur sm:px-8">
          <Link to="/downloads" aria-label="Téléchargés" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-accent-500">
            <Music size={18} className="text-white" />
          </Link>
          <p className="flex min-w-0 flex-1 items-center gap-2 text-sm text-zinc-300">
            <WifiOff size={16} className="shrink-0 text-amber-400" /> {needsLogin ? 'Session expirée' : 'Hors connexion'}
          </p>
          <button className="btn-secondary px-3 py-2 text-sm" disabled={busy} onClick={retry}>
            {!needsLogin && <RefreshCw size={16} className={clsx(busy && 'animate-spin')} />} {needsLogin ? 'Se connecter' : 'Réessayer'}
          </button>
        </header>
        <Outlet />
      </main>
      <div className="max-md:pb-[env(safe-area-inset-bottom)]"><PlayerBar /></div>
    </div>
  );
}
