import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Disc3, Download, FolderCog, Heart, History, Home, LayoutGrid, ListMusic, LogOut, Menu, Mic2, Music, Plus, Search } from 'lucide-react';
import clsx from 'clsx';
import { useSession } from '../lib/auth';
import { logout } from '../lib/api';
import { usePlaylists } from '../lib/playlists';
import { PlayerBar } from './PlayerBar';
import { PlaylistCover } from './Cover';
import { BottomNav, type Tab } from './BottomNav';
import { Sheet, sheetRow } from './Sheet';

const TABS: Tab[] = [
  { to: '/', label: 'Accueil', icon: Home, end: true },
  { to: '/search', label: 'Rechercher', icon: Search },
  { to: '/albums', label: 'Albums', icon: Disc3 },
  { to: '/favorites', label: 'Favoris', icon: Heart },
];

export function Layout() {
  const { user, isAdmin, config } = useSession();
  const { playlists, create } = usePlaylists();
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  const link = ({ isActive }: { isActive: boolean }) =>
    clsx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition', isActive ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white');

  // Pas de prompt() : il n'existe pas dans l'appli de bureau Electron.
  const [naming, setNaming] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const newPlaylist = () => {
    setNewName('');
    setNaming(true);
  };
  async function submitNewPlaylist(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const p = await create(newName.trim());
    setNaming(false);
    navigate(`/playlists/${p.id}`);
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1">
      {/* Barre latérale */}
      <aside className="hidden w-64 shrink-0 flex-col gap-2 border-r border-zinc-900 bg-black/30 p-3 md:flex">
        <Link to="/" className="flex items-center gap-2 px-3 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-accent-500">
            <Music size={16} className="text-white" />
          </span>
          <span className="text-lg font-bold tracking-tight">Music Station</span>
        </Link>

        <nav className="space-y-0.5">
          <NavLink to="/" end className={link}><Home size={18} /> Accueil</NavLink>
          <NavLink to="/search" className={link}><Search size={18} /> Rechercher</NavLink>
          <NavLink to="/albums" className={link}><Disc3 size={18} /> Albums</NavLink>
          <NavLink to="/artists" className={link}><Mic2 size={18} /> Artistes</NavLink>
          <NavLink to="/tracks" className={link}><ListMusic size={18} /> Tous les titres</NavLink>
          <NavLink to="/favorites" className={link}><Heart size={18} /> Favoris</NavLink>
          <NavLink to="/history" className={link}><History size={18} /> Récemment écoutés</NavLink>
          <NavLink to="/downloads" className={link}><Download size={18} /> Téléchargés</NavLink>
        </nav>

        <div className="mt-3 flex items-center justify-between px-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Playlists</p>
          <button onClick={newPlaylist} className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white" aria-label="Nouvelle playlist" title="Nouvelle playlist">
            <Plus size={16} />
          </button>
        </div>
        <div className="-mr-1 flex-1 space-y-0.5 overflow-y-auto pr-1">
          {playlists.length === 0 && <p className="px-3 text-xs text-zinc-600">Créez votre première playlist avec « + ».</p>}
          {playlists.map((p) => (
            <NavLink key={p.id} to={`/playlists/${p.id}`} className={({ isActive }) => clsx('flex items-center gap-3 rounded-lg p-1.5 text-sm transition', isActive ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white')}>
              <PlaylistCover albumIds={p.coverAlbumIds} className="h-9 w-9 shrink-0 rounded" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block text-xs text-zinc-500">{p.trackCount} titre{p.trackCount > 1 ? 's' : ''}</span>
              </span>
            </NavLink>
          ))}
        </div>

        <div className="space-y-0.5 border-t border-zinc-900 pt-2">
          {isAdmin && <NavLink to="/admin/libraries" className={link}><FolderCog size={18} /> Bibliothèques</NavLink>}
          <a href={config.portalUrl} className={link({ isActive: false })}><LayoutGrid size={18} /> Portail Digomis</a>
          <button onClick={() => logout()} className={clsx(link({ isActive: false }), 'w-full')}>
            <LogOut size={18} /> <span className="truncate">Déconnexion ({user.firstName})</span>
          </button>
        </div>
      </aside>

      {/* Contenu */}
      <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain pt-[env(safe-area-inset-top)]">
        <header className="sticky top-0 z-20 hidden items-center gap-3 bg-zinc-950/80 px-8 py-3 backdrop-blur md:flex">
          <form onSubmit={onSearch} className="ml-auto w-full max-w-sm">
            <label className="relative block">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Artiste, album, titre…"
                className="w-full rounded-full border border-zinc-800 bg-zinc-900/80 py-2 pl-9 pr-3 text-sm placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none" />
            </label>
          </form>
        </header>
        <Outlet />
      </main>
      </div>

      <PlayerBar />
      <BottomNav tabs={TABS} more={{ label: 'Plus', icon: Menu, open: moreOpen, onClick: () => setMoreOpen((o) => !o) }} />

      {moreOpen && (
        <Sheet onClose={() => setMoreOpen(false)}>
          {/* Tout choix referme le panneau. */}
          <div onClick={() => setMoreOpen(false)}>
            <Link to="/downloads" className={sheetRow}><Download size={20} /> Téléchargés</Link>
            <Link to="/artists" className={sheetRow}><Mic2 size={20} /> Artistes</Link>
            <Link to="/tracks" className={sheetRow}><ListMusic size={20} /> Tous les titres</Link>
            <Link to="/history" className={sheetRow}><History size={20} /> Récemment écoutés</Link>
            <p className="border-t border-zinc-800 px-5 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider text-zinc-500">Playlists</p>
            <button onClick={newPlaylist} className={sheetRow}><Plus size={20} /> Nouvelle playlist</button>
            {playlists.map((p) => (
              <Link key={p.id} to={`/playlists/${p.id}`} className={sheetRow}>
                <PlaylistCover albumIds={p.coverAlbumIds} className="-ml-2 h-9 w-9 shrink-0 rounded" />
                <span className="-ml-2 min-w-0 flex-1 truncate">{p.name}</span>
                <span className="text-xs text-zinc-500">{p.trackCount} titre{p.trackCount > 1 ? 's' : ''}</span>
              </Link>
            ))}
            <div className="mt-2 border-t border-zinc-800 pt-2">
              {isAdmin && <Link to="/admin/libraries" className={sheetRow}><FolderCog size={20} /> Bibliothèques</Link>}
              <a href={config.portalUrl} className={sheetRow}><LayoutGrid size={20} /> Portail Digomis</a>
              <button onClick={() => logout()} className={sheetRow}><LogOut size={20} /> Déconnexion ({user.firstName})</button>
            </div>
          </div>
        </Sheet>
      )}

      {naming && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-[15vh] backdrop-blur-sm" onClick={() => setNaming(false)}>
          <form onSubmit={submitNewPlaylist} onClick={(e) => e.stopPropagation()} className="card w-full max-w-sm space-y-4 bg-zinc-900 p-5">
            <h2 className="font-semibold">Nouvelle playlist</h2>
            <input className="input" autoFocus placeholder="Nom de la playlist" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setNaming(false)}>Annuler</button>
              <button className="btn-primary" disabled={!newName.trim()}>Créer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('px-4 pb-8 pt-5 sm:px-8 sm:pb-12 md:pt-4', className)}>{children}</div>;
}
