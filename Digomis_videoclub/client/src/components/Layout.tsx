import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { FolderCog, LayoutGrid, LogOut, Search, Play } from 'lucide-react';
import clsx from 'clsx';
import { useSession } from '../lib/auth';
import { logout } from '../lib/api';

export function Layout() {
  const { user, isAdmin, config } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [q, setQ] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  const link = ({ isActive }: { isActive: boolean }) =>
    clsx('rounded-lg px-3 py-1.5 text-sm font-medium transition', isActive ? 'text-white' : 'text-zinc-400 hover:text-white');

  return (
    <div className="min-h-screen">
      <header
        className={clsx(
          'fixed inset-x-0 top-0 z-40 transition-colors duration-300',
          scrolled ? 'bg-zinc-950/95 shadow-lg shadow-black/30 backdrop-blur' : 'bg-gradient-to-b from-zinc-950/90 to-transparent',
        )}
      >
        <div className="flex items-center gap-3 px-4 py-3 sm:gap-6 sm:px-8">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-accent-500">
              <Play size={16} fill="white" className="ml-0.5 text-white" />
            </span>
            <span className="hidden text-lg font-bold tracking-tight sm:inline">Videoclub</span>
          </Link>

          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={link}>Accueil</NavLink>
            <NavLink to="/movies" className={link}>Films</NavLink>
            <NavLink to="/series" className={link}>Séries</NavLink>
          </nav>

          <form onSubmit={onSearch} className="ml-auto hidden max-w-xs flex-1 md:block">
            <label className="relative block">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Rechercher un titre…"
                className="w-full rounded-full border border-zinc-800 bg-zinc-900/80 py-1.5 pl-9 pr-3 text-sm placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
            </label>
          </form>
          <Link to="/search" className="btn-ghost ml-auto md:hidden" aria-label="Rechercher"><Search size={18} /></Link>

          <div className="relative">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-800 text-sm font-semibold uppercase ring-zinc-700 transition hover:ring-2"
              aria-label="Menu utilisateur"
            >
              {user.firstName.charAt(0)}
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 py-1 shadow-2xl">
                <div className="border-b border-zinc-800 px-4 py-3">
                  <p className="truncate font-medium">{user.firstName} {user.lastName}</p>
                  <p className="truncate text-xs text-zinc-500">{user.email}</p>
                </div>
                {isAdmin && (
                  <Link to="/admin/libraries" className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-300 hover:bg-zinc-800">
                    <FolderCog size={16} /> Bibliothèques
                  </Link>
                )}
                <a href={config.portalUrl} className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-300 hover:bg-zinc-800">
                  <LayoutGrid size={16} /> Portail Digomis
                </a>
                <button onClick={() => logout()} className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-zinc-300 hover:bg-zinc-800">
                  <LogOut size={16} /> Déconnexion
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <Outlet />
    </div>
  );
}

/** Conteneur des pages « classiques » (sous la barre de navigation). */
export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return <main className={clsx('px-4 pb-16 pt-24 sm:px-8', className)}>{children}</main>;
}
