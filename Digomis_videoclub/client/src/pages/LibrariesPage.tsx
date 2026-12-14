import { useEffect, useState, type FormEvent } from 'react';
import { ChevronRight, Copy, Film, Folder, FolderMinus, FolderOpen, FolderPlus, RefreshCw, Square, Trash2, Tv, Undo2, Wand2, X, ArrowUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import type { BrowseResult, Library, LibraryType, ScanStatus } from '@digomis-videoclub/shared';
import { api, get } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useSession } from '../lib/auth';
import { formatDate } from '../lib/format';
import { Page } from '../components/Layout';
import { Modal } from '../components/Modal';
import { ErrorState, Spinner } from '../components/Spinner';

export function LibrariesPage() {
  const { config } = useSession();
  const libs = useApi<{ libraries: Library[] }>('/admin/libraries');
  const [status, setStatus] = useState<ScanStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [excluding, setExcluding] = useState<string | null>(null);

  // Suivi du scan en cours (rafraîchi toutes les 1,5 s tant qu'il tourne).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    // Même un scan plus court que l'intervalle se repère à sa date de fin.
    let finished: string | null | undefined;
    const poll = async () => {
      try {
        const s = await get<ScanStatus>('/admin/scan/status');
        setStatus(s);
        if (finished !== undefined && s.finishedAt && s.finishedAt !== finished) libs.reload();
        finished = s.finishedAt;
        timer = setTimeout(poll, s.running ? 1500 : 5000);
      } catch {
        timer = setTimeout(poll, 5000);
      }
    };
    poll();
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function scan(libraryId?: string, retryUnmatched = false) {
    setError(null);
    try {
      setStatus(await api<ScanStatus>('POST', '/admin/scan', { libraryId, retryUnmatched }));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function stop() {
    setStatus(await api<ScanStatus>('POST', '/admin/scan/stop'));
  }

  async function remove(lib: Library) {
    if (!confirm(`Retirer « ${lib.name} » du Videoclub ?\n\nLes fichiers du NAS ne sont PAS supprimés, seul l’index l’est.`)) return;
    await api('DELETE', `/admin/libraries/${lib.id}`);
    libs.reload();
  }

  const excludingLib = libs.data?.libraries.find((l) => l.id === excluding);

  return (
    <Page className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Bibliothèques</h1>
          <p className="mt-1 text-zinc-400">Les dossiers du NAS indexés par le Videoclub.</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button className="btn-secondary flex-1 whitespace-nowrap sm:flex-none" disabled={status?.running} onClick={() => scan()}>
            <RefreshCw size={16} className={clsx(status?.running && 'animate-spin')} /> Tout rescanner
          </button>
          <button className="btn-primary flex-1 sm:flex-none" onClick={() => setAdding(true)}><FolderPlus size={16} /> Ajouter</button>
        </div>
      </div>

      {!config.tmdbEnabled && (
        <div className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          <strong>TMDB n’est pas configuré</strong> : les films garderont le titre de leur fichier, sans affiche ni résumé.
          Ajoutez <code className="rounded bg-black/30 px-1">TMDB_API_KEY</code> dans le <code className="rounded bg-black/30 px-1">.env</code> du serveur
          (clé gratuite sur themoviedb.org), puis redémarrez.
        </div>
      )}

      {status && (status.running || status.finishedAt) && <ScanPanel status={status} onStop={stop} />}
      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      <div className="mt-6 space-y-3">
        {libs.loading && !libs.data && <Spinner />}
        {libs.error && <ErrorState message={libs.error} onRetry={libs.reload} />}
        {libs.data?.libraries.length === 0 && (
          <div className="card flex flex-col items-center p-10 text-center">
            <FolderOpen size={36} className="text-zinc-600" />
            <p className="mt-4 font-medium">Aucune bibliothèque</p>
            <p className="mt-1 text-sm text-zinc-400">Ajoutez par exemple votre dossier « Films » puis votre dossier « Séries ».</p>
          </div>
        )}
        {libs.data?.libraries.map((lib) => {
          const Icon = lib.type === 'movies' ? Film : Tv;
          return (
            <div key={lib.id} className="card flex flex-wrap items-center gap-x-4 gap-y-2 p-4 sm:p-5">
              <div className={clsx('flex h-12 w-12 items-center justify-center rounded-xl', lib.type === 'movies' ? 'bg-brand-500/15 text-brand-400' : 'bg-sky-500/15 text-sky-400')}>
                <Icon size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{lib.name}</p>
                <p className="truncate font-mono text-xs text-zinc-500">{lib.path}</p>
                <p className="mt-1 text-sm text-zinc-400">
                  {[
                    (lib.movieCount > 0 || lib.type === 'movies') && `${lib.movieCount} film${lib.movieCount > 1 ? 's' : ''}`,
                    (lib.seriesCount > 0 || lib.type === 'series') && `${lib.seriesCount} série${lib.seriesCount > 1 ? 's' : ''}`,
                  ].filter(Boolean).join(' · ')}
                  {lib.unsortedCount > 0 && <> · <Link to="/admin/unsorted" className="text-amber-400 underline">{lib.unsortedCount} à classer</Link></>}
                  {lib.ignoredCount > 0 && <> · <Link to="/admin/ignored" className="underline">{lib.ignoredCount} retiré{lib.ignoredCount > 1 ? 's' : ''}</Link></>}
                  {lib.unmatchedCount > 0 && <span className="text-amber-400"> · {lib.unmatchedCount} à identifier</span>}
                  {' · '}{lib.lastScanAt ? `scanné le ${formatDate(lib.lastScanAt)}` : 'jamais scanné'}
                </p>
              </div>
              <div className="flex w-full justify-end gap-1 sm:w-auto">
                {lib.unmatchedCount > 0 && config.tmdbEnabled && (
                  <button className="btn-ghost text-sm" disabled={status?.running} onClick={() => scan(lib.id, true)} title="Relancer l’identification TMDB des titres non trouvés">
                    <Wand2 size={16} /> Identifier
                  </button>
                )}
                <button className="btn-ghost text-sm" onClick={() => setExcluding(lib.id)}><FolderMinus size={16} /> {lib.excluded.length ? `${lib.excluded.length} exclu${lib.excluded.length > 1 ? 's' : ''}` : 'Exclure'}</button>
                <button className="btn-ghost text-sm" disabled={status?.running} onClick={() => scan(lib.id)}><RefreshCw size={16} /> Scanner</button>
                <button className="btn-ghost text-red-400 hover:bg-red-500/10" onClick={() => remove(lib)} title="Retirer" aria-label="Retirer"><Trash2 size={16} /></button>
              </div>
            </div>
          );
        })}
      </div>

      {(libs.data?.libraries.length ?? 0) > 0 && (
        <Link to="/admin/duplicates" className="card mt-3 flex items-center gap-4 p-4 hover:border-zinc-700 sm:p-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400"><Copy size={22} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Doublons</span>
            <span className="block text-sm text-zinc-400">Repérer les vidéos présentes en plusieurs exemplaires</span>
          </span>
          <ChevronRight size={18} className="text-zinc-600" />
        </Link>
      )}

      {excludingLib && <ExcludedModal library={excludingLib} onClose={() => setExcluding(null)} onChange={libs.reload} />}
      {adding && <AddLibraryModal onClose={() => setAdding(false)} onAdded={() => { setAdding(false); libs.reload(); }} />}
    </Page>
  );
}

function ScanPanel({ status, onStop }: { status: ScanStatus; onStop: () => void }) {
  const pct = status.total ? Math.round((status.processed / status.total) * 100) : 0;
  return (
    <div className="card mt-6 p-5">
      {status.running ? (
        <>
          {status.phase === 'search' ? (
            <>
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="min-w-0 truncate font-medium">Recherche des fichiers — {status.libraryName}</p>
                <button type="button" className="btn-ghost -my-1 shrink-0 py-1 text-sm" disabled={status.stopping} onClick={onStop}>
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
            <p className="min-w-0 truncate font-medium">
              {status.phase === 'metadata' ? 'Récupération des fiches TMDB' : 'Analyse des fichiers'} — {status.libraryName}
            </p>
            <p className="ml-auto whitespace-nowrap text-zinc-400">{status.processed} / {status.total}</p>
            <button type="button" className="btn-ghost -my-1 shrink-0 py-1 text-sm" disabled={status.stopping} onClick={onStop}>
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
          Dernier scan terminé : <strong>{status.added}</strong> ajout{status.added > 1 ? 's' : ''},{' '}
          <strong>{status.removed}</strong> suppression{status.removed > 1 ? 's' : ''}.
        </p>
      )}
      {status.errors.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-amber-400">{status.errors.length} avertissement{status.errors.length > 1 ? 's' : ''}</summary>
          <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto font-mono text-xs text-zinc-400">
            {status.errors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

function AddLibraryModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<LibraryType>('movies');
  const [path, setPath] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('POST', '/admin/libraries', { name: name || (type === 'movies' ? 'Films' : 'Séries'), type, path });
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

        <div className="grid grid-cols-2 gap-3">
          {(['movies', 'series'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setType(t)}
              className={clsx('flex items-center gap-3 rounded-xl border p-4 text-left transition', type === t ? 'border-brand-500 bg-brand-500/10' : 'border-zinc-800 hover:border-zinc-700')}>
              {t === 'movies' ? <Film size={20} /> : <Tv size={20} />}
              <span className="font-medium">{t === 'movies' ? 'Films' : 'Séries'}</span>
            </button>
          ))}
        </div>
        <p className="-mt-2 text-xs text-zinc-500">
          {type === 'movies'
            ? 'Ex. « Le Prénom (2012).mkv » ou « Le Prénom (2012)/film.mkv ».'
            : 'Un dossier par série, ex. « Dark/Saison 1/Dark S01E01.mkv ».'}
        </p>

        <div>
          <label className="label" htmlFor="lib-name">Nom</label>
          <input id="lib-name" className="input" placeholder={type === 'movies' ? 'Films' : 'Séries'} value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div>
          <label className="label" htmlFor="lib-path">Dossier sur le NAS</label>
          <div className="flex gap-2">
            <input id="lib-path" className="input font-mono text-sm" required placeholder="/mnt/media/Films" value={path} onChange={(e) => setPath(e.target.value)} />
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

/** Dossiers d'une bibliothèque que les scans ne doivent pas parcourir. */
function ExcludedModal({ library, onClose, onChange }: { library: Library; onClose: () => void; onChange: () => void }) {
  const [browsing, setBrowsing] = useState(library.excluded.length === 0);
  const [picked, setPicked] = useState<{ path: string; count: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const pick = (path: string) => run(async () => {
    const { count } = await get<{ count: number }>(`/admin/libraries/${library.id}/excluded/preview?path=${encodeURIComponent(path)}`);
    setPicked({ path, count });
  });
  const exclude = () => run(async () => {
    await api('POST', `/admin/libraries/${library.id}/excluded`, { path: picked!.path });
    setPicked(null);
    setBrowsing(false);
    onChange();
  });
  const restore = (id: string) => run(async () => {
    await api('DELETE', `/admin/excluded/${id}`);
    onChange();
  });

  return (
    <Modal title={`Dossiers exclus de « ${library.name} »`} onClose={onClose}>
      <p className="text-sm text-zinc-400">Les scans ne parcourent pas ces dossiers, et leurs vidéos ne sont pas dans le Videoclub. Rien ne change sur le disque.</p>
      {library.excluded.length > 0 && (
        <ul className="mt-4 divide-y divide-zinc-800 rounded-xl border border-zinc-800">
          {library.excluded.map((e) => (
            <li key={e.id} className="flex items-center gap-2 py-1 pl-3 pr-1">
              <FolderMinus size={16} className="shrink-0 text-zinc-500" />
              <span className="min-w-0 flex-1 break-words text-sm">{e.folder.replaceAll('\\', '/')}</span>
              <button className="btn-ghost shrink-0 text-sm" disabled={busy} onClick={() => restore(e.id)}><Undo2 size={14} /> Remettre</button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      {picked ? (
        <div className="mt-4 rounded-xl border border-zinc-800 p-4">
          <p className="break-all font-mono text-xs text-zinc-400">{picked.path}</p>
          <p className="mt-2 text-sm">
            {picked.count === 0 ? 'Aucune vidéo de ce dossier n’est dans le Videoclub pour l’instant.'
              : `${picked.count} vidéo${picked.count > 1 ? 's quitteront' : ' quittera'} le Videoclub, avec ${picked.count > 1 ? 'leurs' : 'ses'} positions de lecture et ${picked.count > 1 ? 'leur' : 'son'} classement.`}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setPicked(null)}>Annuler</button>
            <button className="btn-primary" disabled={busy} onClick={exclude}><FolderMinus size={16} /> Exclure</button>
          </div>
        </div>
      ) : browsing ? (
        <FolderBrowser initial={library.path} root={library.path} pickLabel="Exclure ce dossier" onPick={pick} />
      ) : (
        <button className="btn-secondary mt-4 w-full" onClick={() => setBrowsing(true)}><FolderMinus size={16} /> Exclure un dossier</button>
      )}
    </Modal>
  );
}

function FolderBrowser({ initial, root, pickLabel = 'Choisir ce dossier', onPick }: {
  initial: string;
  /** Présent : on ne peut ni remonter au-dessus, ni choisir ce dossier lui-même. */
  root?: string;
  pickLabel?: string;
  onPick: (path: string) => void;
}) {
  const [current, setCurrent] = useState<string>(initial);
  const [data, setData] = useState<BrowseResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    get<BrowseResult>(`/admin/fs/browse${current ? `?path=${encodeURIComponent(current)}` : ''}`)
      .then(setData)
      .catch((e) => {
        setError(e.message);
        if (current) setCurrent('');
      });
  }, [current]);

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2">
        <p className="truncate font-mono text-xs text-zinc-400">{data?.path ?? 'Racines'}</p>
        {data?.path && data.path !== root && <button type="button" className="btn-primary shrink-0 px-3 py-1 text-xs" onClick={() => onPick(data.path!)}>{pickLabel}</button>}
      </div>
      {error && <p className="px-3 py-2 text-xs text-red-400">{error}</p>}
      <ul className="max-h-60 overflow-y-auto py-1 text-sm">
        {data?.path && data.path !== root && (
          <li>
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 touch:py-3 text-zinc-400 hover:bg-zinc-900" onClick={() => setCurrent(data.parent ?? '')}>
              <ArrowUp size={14} /> Dossier parent
            </button>
          </li>
        )}
        {data?.dirs.map((d) => (
          <li key={d.path}>
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 touch:py-3 hover:bg-zinc-900" onClick={() => setCurrent(d.path)}>
              <Folder size={14} className="text-amber-400" /> <span className="flex-1 truncate text-left">{d.name}</span> <ChevronRight size={14} className="text-zinc-600" />
            </button>
          </li>
        ))}
        {data && data.dirs.length === 0 && <li className="px-3 py-2 text-xs text-zinc-500">Aucun sous-dossier.</li>}
      </ul>
    </div>
  );
}
