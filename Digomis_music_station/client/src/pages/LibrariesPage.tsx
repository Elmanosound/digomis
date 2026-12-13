import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { FolderOpen, FolderPlus, Music, RefreshCw, Square, Trash2, X } from 'lucide-react';
import clsx from 'clsx';
import type { Library, ScanStatus } from '@digomis-music/shared';
import { api, get } from '../lib/api';
import { useApi } from '../lib/hooks';
import { formatDate } from '../lib/dates';
import { Page } from '../components/Layout';
import { ErrorState, Spinner } from '../components/Spinner';
import { FolderBrowser } from '../components/FolderBrowser';

export function LibrariesPage() {
  const libs = useApi<{ libraries: Library[] }>('/admin/libraries');
  const [status, setStatus] = useState<ScanStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let wasRunning = false;
    const poll = async () => {
      try {
        const s = await get<ScanStatus>('/admin/scan/status');
        setStatus(s);
        if (wasRunning && !s.running) libs.reload();
        wasRunning = s.running;
        timer = setTimeout(poll, s.running ? 1500 : 5000);
      } catch {
        timer = setTimeout(poll, 5000);
      }
    };
    poll();
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function scan(libraryId?: string) {
    setError(null);
    try {
      setStatus(await api<ScanStatus>('POST', '/admin/scan', { libraryId }));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function stop() {
    setStatus(await api<ScanStatus>('POST', '/admin/scan/stop'));
  }

  async function remove(lib: Library) {
    if (!confirm(`Retirer « ${lib.name} » de Music Station ?\n\nVos fichiers ne sont PAS supprimés, seul l’index l’est. Les playlists perdront ces titres.`)) return;
    await api('DELETE', `/admin/libraries/${lib.id}`);
    libs.reload();
  }

  const pct = status?.total ? Math.round((status.processed / status.total) * 100) : 0;

  return (
    <Page className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Bibliothèques</h1>
          <p className="mt-1 text-zinc-400">Les dossiers de musique du mini PC. Titres, artistes et pochettes viennent des tags des fichiers.</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button className="btn-secondary flex-1 whitespace-nowrap sm:flex-none" disabled={status?.running} onClick={() => scan()}>
            <RefreshCw size={16} className={clsx(status?.running && 'animate-spin')} /> Tout rescanner
          </button>
          <button className="btn-primary flex-1 sm:flex-none" onClick={() => setAdding(true)}><FolderPlus size={16} /> Ajouter</button>
        </div>
      </div>

      {status && (status.running || status.finishedAt) && (
        <div className="card mt-6 p-5">
          {status.running ? (
            <>
          {status.phase === 'search' ? (
            <>
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="min-w-0 truncate font-medium">Recherche des fichiers — {status.libraryName}</p>
                <button type="button" className="btn-ghost -my-1 shrink-0 py-1 text-sm" disabled={status.stopping} onClick={stop}>
                  <Square size={14} /> {status.stopping ? 'Arrêt…' : 'Arrêter'}
                </button>
              </div>
              <div className="mt-3 h-1.5 animate-pulse rounded-full bg-brand-500/50" />
              <p className="mt-2 text-sm text-zinc-400">
                {status.folders.toLocaleString('fr-FR')} dossiers parcourus, {status.found.toLocaleString('fr-FR')} fichiers trouvés
              </p>
              {status.currentPath && <p className="truncate font-mono text-xs text-zinc-500" title={status.currentPath}>{status.currentPath}</p>}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="min-w-0 truncate font-medium">Lecture des tags — {status.libraryName}</p>
                <p className="ml-auto whitespace-nowrap text-zinc-400">{status.processed} / {status.total}</p>
                <button type="button" className="btn-ghost -my-1 shrink-0 py-1 text-sm" disabled={status.stopping} onClick={stop}>
                  <Square size={14} /> {status.stopping ? 'Arrêt…' : 'Arrêter'}
                </button>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                <div className="h-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} />
              </div>
            </>
          )}
          {status.waiting > 0 && <p className="mt-2 text-sm text-zinc-400">{status.waiting} autre{status.waiting > 1 ? 's' : ''} scan{status.waiting > 1 ? 's' : ''} en attente.</p>}
            </>
          ) : (
            <p className="text-sm text-zinc-300">
              Dernier scan : <strong>{status.added}</strong> ajout(s), <strong>{status.updated}</strong> mise(s) à jour,{' '}
              <strong>{status.removed}</strong> suppression(s).
            </p>
          )}
          {status.errors.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-amber-400">{status.errors.length} avertissement(s)</summary>
              <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto font-mono text-xs text-zinc-400">
                {status.errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      <div className="mt-6 space-y-3">
        {libs.loading && !libs.data && <Spinner />}
        {libs.error && <ErrorState message={libs.error} onRetry={libs.reload} />}
        {libs.data?.libraries.length === 0 && (
          <div className="card flex flex-col items-center p-10 text-center">
            <FolderOpen size={36} className="text-zinc-600" />
            <p className="mt-4 font-medium">Aucune bibliothèque</p>
            <p className="mt-1 text-sm text-zinc-400">Ajoutez votre dossier « Musique » (ex. /mnt/media/Musique).</p>
          </div>
        )}
        {libs.data?.libraries.map((lib) => (
          <div key={lib.id} className="card flex flex-wrap items-center gap-x-4 gap-y-2 p-4 sm:p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500/15 text-brand-400"><Music size={22} /></div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{lib.name}</p>
              <p className="truncate font-mono text-xs text-zinc-500">{lib.path}</p>
              <p className="mt-1 text-sm text-zinc-400">
                {lib.trackCount.toLocaleString('fr-FR')} titre{lib.trackCount > 1 ? 's' : ''} ·{' '}
                {lib.lastScanAt ? `scanné le ${formatDate(lib.lastScanAt)}` : 'jamais scanné'}
                {lib.ignoredCount > 0 && <> · <Link to="/admin/ignored" className="text-brand-400 hover:underline">{lib.ignoredCount.toLocaleString('fr-FR')} retiré{lib.ignoredCount > 1 ? 's' : ''}</Link></>}
              </p>
            </div>
            <div className="flex w-full justify-end gap-1 sm:w-auto">
              <button className="btn-ghost text-sm" disabled={status?.running} onClick={() => scan(lib.id)}><RefreshCw size={16} /> Scanner</button>
              <button className="btn-ghost text-red-400 hover:bg-red-500/10" onClick={() => remove(lib)} title="Retirer" aria-label="Retirer"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>

      {adding && <AddLibraryModal onClose={() => setAdding(false)} onAdded={() => { setAdding(false); libs.reload(); }} />}
    </Page>
  );
}

function AddLibraryModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('POST', '/admin/libraries', { name: name || 'Musique', path });
      onAdded();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-[5vh] sm:pt-[10vh] backdrop-blur-sm" onClick={onClose}>
      <form onSubmit={submit} className="card w-full max-w-lg space-y-5 bg-zinc-900 p-4 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Nouvelle bibliothèque</h2>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>
        <p className="text-xs text-zinc-500">
          Tous les sous-dossiers sont analysés. Rangement conseillé : « Artiste/Album/01 - Titre.flac », avec la pochette
          intégrée aux fichiers ou un cover.jpg dans le dossier de l’album.
        </p>
        <div>
          <label className="label" htmlFor="lib-name">Nom</label>
          <input id="lib-name" className="input" placeholder="Musique" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="lib-path">Dossier sur le mini PC</label>
          <div className="flex gap-2">
            <input id="lib-path" className="input font-mono text-sm" required placeholder="/mnt/media/Musique" value={path} onChange={(e) => setPath(e.target.value)} />
            <button type="button" className="btn-secondary shrink-0" aria-label="Parcourir" onClick={() => setBrowsing((b) => !b)}><FolderOpen size={16} /> <span className="hidden sm:inline">Parcourir</span></button>
          </div>
          {browsing && <FolderBrowser initial={path} onPick={(p) => { setPath(p); setBrowsing(false); }} />}
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Annuler</button>
          <button className="btn-primary" disabled={busy || !path}>{busy ? 'Ajout…' : 'Ajouter et scanner'}</button>
        </div>
      </form>
    </div>
  );
}
