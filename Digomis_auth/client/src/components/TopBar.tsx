import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Users } from 'lucide-react';
import { useAuth } from '../auth';
import { Logo } from './Logo';

export function TopBar() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-900 bg-zinc-950/80 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link to="/"><Logo /></Link>
        <nav className="flex items-center gap-1 text-sm">
          {user?.role === 'admin' && (
            <Link to="/users" className="btn-ghost min-h-10" aria-label="Comptes"><Users size={18} /> <span className="hidden sm:inline">Comptes</span></Link>
          )}
          <Link to="/account" className="btn-ghost min-h-10" aria-label="Mon compte"><KeyRound size={18} /> <span className="hidden sm:inline">Mon compte</span></Link>
          <button
            className="btn-ghost min-h-10"
            aria-label="Déconnexion"
            onClick={async () => {
              await signOut();
              navigate('/login');
            }}
          >
            <LogOut size={18} /> <span className="hidden sm:inline">Déconnexion</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
