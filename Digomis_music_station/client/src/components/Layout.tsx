import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Disc3, FolderCog, Heart, History, Home, LayoutGrid, ListMusic, LogOut, Mic2, Music, Plus, Search } from 'lucide-react';
import clsx from 'clsx';
import { useSession } from '../lib/auth';
import { logout } from '../lib/api';
import { usePlaylists } from '../lib/playlists';
import { PlayerBar } from './PlayerBar';
import { PlaylistCover } from './Cover';

export function Layout() {
  const { user, isAdmin, config } = useSession();
  const { playlists, create } = usePlaylists();
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  const link = ({ isActive }: { isActive: boolean }) =>
    clsx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition', isActive ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white');

  // Pas de prompt() : il n'existe pas dans l'appli de bureau Electron.
  const [naming, setNaming] = useState(false);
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
    <div className="flex h-screen overflow-hidden pb-20">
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
      <main className="flex-1 overflow-y-auto">
        <header className="sticky top-0 z-20 flex items-center gap-3 bg-zinc-950/80 px-4 py-3 backdrop-blur sm:px-8">
          <nav className="flex gap-1 md:hidden">
            <NavLink to="/" end className={link}><Home size={18} /></NavLink>
            <NavLink to="/albums" className={link}><Disc3 size={18} /></NavLink>
            <NavLink to="/artists" className={link}><Mic2 size={18} /></NavLink>
            <NavLink to="/favorites" className={link}><Heart size={18} /></NavLink>
          </nav>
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

      <PlayerBar />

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
  return <div className={clsx('px-4 pb-12 pt-4 sm:px-8', className)}>{children}</div>;
}
