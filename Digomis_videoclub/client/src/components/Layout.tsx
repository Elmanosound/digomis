import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bookmark, Clapperboard, FolderCog, Home, Layers, LayoutGrid, LogOut, Search, Play, Tv } from 'lucide-react';
import clsx from 'clsx';
import { useSession } from '../lib/auth';
import { logout } from '../lib/api';
import { BottomNav, type Tab } from './BottomNav';

const TABS: Tab[] = [
  { to: '/', label: 'Accueil', icon: Home, end: true },
  { to: '/movies', label: 'Films', icon: Clapperboard },
  { to: '/series', label: 'Séries', icon: Tv },
  { to: '/collections', label: 'Collections', icon: Layers },
  { to: '/search', label: 'Rechercher', icon: Search },
];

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

  // Toucher ou cliquer ailleurs referme le menu.
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenuOpen(false);
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [menuOpen]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  const link = ({ isActive }: { isActive: boolean }) =>
    clsx('rounded-lg px-3 py-1.5 text-sm font-medium transition', isActive ? 'text-white' : 'text-zinc-400 hover:text-white');

  return (
    <div className="min-h-dvh">
      <header
        className={clsx(
          'fixed inset-x-0 top-0 z-40 pt-[env(safe-area-inset-top)] transition-colors duration-300',
          scrolled ? 'bg-zinc-950/95 shadow-lg shadow-black/30 backdrop-blur' : 'bg-gradient-to-b from-zinc-950/90 to-transparent',
        )}
      >
        <div className="flex items-center gap-3 px-4 py-3 sm:gap-6 sm:px-8">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-accent-500">
              <Play size={16} fill="white" className="ml-0.5 text-white" />
            </span>
            <span className="text-lg font-bold tracking-tight">Videoclub</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <NavLink to="/" end className={link}>Accueil</NavLink>
            <NavLink to="/movies" className={link}>Films</NavLink>
            <NavLink to="/series" className={link}>Séries</NavLink>
            <NavLink to="/collections" className={link}>Collections</NavLink>
            <NavLink to="/list" className={link}>Ma liste</NavLink>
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

          <div ref={menuRef} className="relative ml-auto md:ml-0">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800 text-sm font-semibold uppercase ring-zinc-700 transition hover:ring-2"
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
                <Link to="/list" className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-zinc-800">
                  <Bookmark size={16} /> Ma liste
                </Link>
                {isAdmin && (
                  <Link to="/admin/libraries" className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-zinc-800">
                    <FolderCog size={16} /> Bibliothèques
                  </Link>
                )}
                <a href={config.portalUrl} className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-zinc-800">
                  <LayoutGrid size={16} /> Portail Digomis
                </a>
                <button onClick={() => logout()} className="flex w-full items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-zinc-800">
                  <LogOut size={16} /> Déconnexion
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <Outlet />
      {/* Réserve la place de la barre d'onglets sous la page. */}
      <div className="h-[calc(3.5rem+env(safe-area-inset-bottom))] md:hidden" />
      <BottomNav tabs={TABS} className="fixed inset-x-0 bottom-0 z-40" />
    </div>
  );
}

/** Conteneur des pages « classiques » (sous la barre de navigation). */
export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return <main className={clsx('px-4 pb-10 pt-20 sm:px-8 sm:pb-16 sm:pt-24', className)}>{children}</main>;
}
