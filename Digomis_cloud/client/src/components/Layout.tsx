import type { ReactNode } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Cloud, HardDrive, LayoutGrid, Link2, LogOut, Search, Trash2, Users } from 'lucide-react';
import clsx from 'clsx';
import type { StorageInfo } from '@digomis-cloud/shared';
import { useSession } from '../lib/auth';
import { logout } from '../lib/api';
import { useApi } from '../lib/hooks';
import { formatBytes } from '../lib/files';
import { UploadPanel } from './UploadPanel';
import { useEffect, useState, type FormEvent } from 'react';
import { useUploads } from '../lib/upload';

export function Layout() {
  const { user, config } = useSession();
  const navigate = useNavigate();
  const storage = useApi<StorageInfo>('/storage');
  const uploads = useUploads();
  const [q, setQ] = useState('');

  // Rafraîchit l'espace occupé après les envois.
  useEffect(() => uploads.onDone(() => storage.reload()), [uploads, storage.reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const link = ({ isActive }: { isActive: boolean }) =>
    clsx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition', isActive ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white');

  function onSearch(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  const disk = storage.data?.disk;
  const usedPct = disk ? Math.round(((disk.totalBytes - disk.freeBytes) / disk.totalBytes) * 100) : 0;

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="hidden w-64 shrink-0 flex-col gap-2 border-r border-zinc-900 bg-black/30 p-3 md:flex">
        <Link to="/" className="flex items-center gap-2 px-3 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-accent-500">
            <Cloud size={16} className="text-white" />
          </span>
          <span className="text-lg font-bold tracking-tight">Cloud</span>
        </Link>
        <nav className="space-y-0.5">
          <NavLink to="/files/me" className={link}><HardDrive size={18} /> Mes fichiers</NavLink>
          <NavLink to="/files/shared" className={link}><Users size={18} /> Partagé</NavLink>
          <NavLink to="/search" className={link}><Search size={18} /> Rechercher</NavLink>
          <NavLink to="/shares" className={link}><Link2 size={18} /> Liens partagés</NavLink>
          <NavLink to="/trash" className={link}><Trash2 size={18} /> Corbeille</NavLink>
        </nav>

        <div className="mt-auto space-y-3">
          {storage.data && (
            <div className="rounded-xl bg-zinc-900/60 p-3 text-xs text-zinc-400">
              {storage.data.spaces.map((s) => (
                <p key={s.id} className="flex justify-between"><span>{s.name}</span><span className="tabular-nums text-zinc-300">{formatBytes(s.usedBytes)}</span></p>
              ))}
              {disk && (
                <>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                    <div className={clsx('h-full', usedPct > 90 ? 'bg-red-500' : 'bg-brand-500')} style={{ width: `${usedPct}%` }} />
                  </div>
                  <p className="mt-1.5">{formatBytes(disk.freeBytes)} libres sur {formatBytes(disk.totalBytes)}</p>
                </>
              )}
            </div>
          )}
          <div className="space-y-0.5 border-t border-zinc-900 pt-2">
            <a href={config.portalUrl} className={link({ isActive: false })}><LayoutGrid size={18} /> Portail Digomis</a>
            <button onClick={() => logout()} className={clsx(link({ isActive: false }), 'w-full')}>
              <LogOut size={18} /> <span className="truncate">Déconnexion ({user.firstName})</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex items-center gap-3 border-b border-zinc-900 px-4 py-3 sm:px-6">
          <nav className="flex gap-1 md:hidden">
            <NavLink to="/files/me" className={link}><HardDrive size={18} /></NavLink>
            <NavLink to="/files/shared" className={link}><Users size={18} /></NavLink>
            <NavLink to="/trash" className={link}><Trash2 size={18} /></NavLink>
          </nav>
          <form onSubmit={onSearch} className="ml-auto w-full max-w-sm">
            <label className="relative block">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un fichier…"
                className="w-full rounded-full border border-zinc-800 bg-zinc-900/80 py-2 pl-9 pr-3 text-sm placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none" />
            </label>
          </form>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto"><Outlet /></div>
      </main>
      <UploadPanel />
    </div>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('px-4 py-6 sm:px-6', className)}>{children}</div>;
}
