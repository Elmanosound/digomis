// Pages de navigation paginées : albums, artistes, tous les titres.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Disc3, EyeOff, ListChecks, ListMusic, Mic2, Play, Search, Shuffle } from 'lucide-react';
import type { AlbumSummary, ArtistSummary, Paginated, Track } from '@digomis-music/shared';
import { get } from '../lib/api';
import { useApi, useDebounced } from '../lib/hooks';
import { useSession } from '../lib/auth';
import { plural } from '../lib/format';
import { usePlayer } from '../lib/player';
import { useToast } from '../lib/toast';
import { applyUpdate } from '../lib/tracks';
import { AlbumCard, AlbumCheck, ArtistCard, CardGrid } from '../components/Cards';
import { RemoveDialog } from '../components/RemoveDialog';
import { SelectionBar } from '../components/SelectionBar';
import { TrackChecklist, TrackList } from '../components/TrackList';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';
import { Page } from '../components/Layout';
import { usePlayAlbum } from './HomePage';

/** Liste paginée cumulative (« Afficher plus ») avec filtre et tri. */
function usePaged<T>(endpoint: string, pageSize: number, defaultSort: string) {
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort') ?? defaultSort;
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<T[]>([]);

  useEffect(() => setPage(1), [sort, q]);
  const qs = new URLSearchParams({ sort, page: String(page), pageSize: String(pageSize) });
  if (q) qs.set('search', q);
  const res = useApi<Paginated<T>>(`${endpoint}?${qs}`);
  useEffect(() => {
    if (res.data) setItems((prev) => (res.data!.page === 1 ? res.data!.items : [...prev, ...res.data!.items]));
  }, [res.data]);

  const setSort = (s: string) => setParams(s === defaultSort ? {} : { sort: s }, { replace: true });
  return { ...res, items, setItems, sort, setSort, search, setSearch, q, more: () => setPage((p) => p + 1), restart: () => (page === 1 ? void res.reload() : setPage(1)) };
}

function Toolbar({ title, total, search, setSearch, sort, setSort, sorts, actions }: {
  title: string; total?: number; search: string; setSearch: (s: string) => void;
  sort: string; setSort: (s: string) => void; sorts: [string, string][]; actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {total !== undefined && <p className="mt-1 text-sm text-zinc-500">{total.toLocaleString('fr-FR')}</p>}
      </div>
      <div className="flex w-full flex-wrap gap-2 sm:w-auto">
        {actions && <div className="flex w-full gap-2 sm:w-auto [&>*]:flex-1">{actions}</div>}
        <label className="relative flex-1 sm:flex-none">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input className="input w-full py-2 sm:w-52 pl-9" placeholder="Filtrer…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <select className="input w-auto py-2" value={sort} onChange={(e) => setSort(e.target.value)}>
          {sorts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
    </div>
  );
}

function MoreButton({ shown, total, loading, onClick }: { shown: number; total?: number; loading: boolean; onClick: () => void }) {
  if (total === undefined || shown >= total) return null;
  return (
    <div className="mt-10 flex justify-center">
      <button className="btn-secondary" disabled={loading} onClick={onClick}>{loading ? 'Chargement…' : 'Afficher plus'}</button>
    </div>
  );
}

/** Choix de plusieurs albums ou titres à retirer (admins). */
function useRemoval(what: 'album' | 'titre', onRemoved: () => void) {
  const { isAdmin } = useSession();
  const notify = useToast();
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [removing, setRemoving] = useState(false);
  const toggle = (id: string) => setSelected((s) => {
    const next = new Set(s);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const stop = () => { setSelected(null); setRemoving(false); };
  const ids = [...(selected ?? [])];
  return {
    selected,
    toggle,
    button: isAdmin && !selected && <button className="btn-secondary" onClick={() => setSelected(new Set())}><ListChecks size={16} /> Choisir</button>,
    footer: selected && (
      <>
        <SelectionBar count={ids.length} onCancel={stop}>
          <button className="btn-ghost text-red-400 hover:bg-red-500/10" disabled={!ids.length} onClick={() => setRemoving(true)}><EyeOff size={16} /> Retirer</button>
        </SelectionBar>
        {removing && (
          <RemoveDialog title={`Retirer ${plural(ids.length, what)} de Music ?`} {...(what === 'album' ? { albumIds: ids } : { trackIds: ids })} onClose={() => setRemoving(false)}
            onDone={() => { notify(`${plural(ids.length, what)} retiré${ids.length > 1 ? 's' : ''}`); stop(); onRemoved(); }} />
        )}
      </>
    ),
  };
}

export function AlbumsPage() {
  const p = usePaged<AlbumSummary>('/albums', 120, 'title');
  const removal = useRemoval('album', p.restart);
  const playAlbum = usePlayAlbum();
  return (
    <Page>
      <Toolbar title="Albums" total={p.data?.total} search={p.search} setSearch={p.setSearch} sort={p.sort} setSort={p.setSort}
        sorts={[['title', 'Titre'], ['artist', 'Artiste'], ['year', 'Année'], ['added', 'Ajout récent']]} actions={removal.button} />
      {p.error ? <ErrorState message={p.error} onRetry={p.reload} />
        : p.loading && !p.items.length ? <Spinner />
          : !p.items.length ? <EmptyState icon={Disc3} title={p.q ? 'Aucun album trouvé' : 'Aucun album'} />
            : <CardGrid>{p.items.map((a) => (removal.selected
              ? <AlbumCheck key={a.id} album={a} checked={removal.selected.has(a.id)} onToggle={() => removal.toggle(a.id)} />
              : <AlbumCard key={a.id} album={a} onPlay={() => playAlbum(a)} />))}</CardGrid>}
      <MoreButton shown={p.items.length} total={p.data?.total} loading={p.loading} onClick={p.more} />
      {removal.footer}
    </Page>
  );
}

export function ArtistsPage() {
  const p = usePaged<ArtistSummary>('/artists', 120, 'title');
  return (
    <Page>
      <Toolbar title="Artistes" total={p.data?.total} search={p.search} setSearch={p.setSearch} sort={p.sort} setSort={p.setSort}
        sorts={[['title', 'Nom']]} />
      {p.error ? <ErrorState message={p.error} onRetry={p.reload} />
        : p.loading && !p.items.length ? <Spinner />
          : !p.items.length ? <EmptyState icon={Mic2} title={p.q ? 'Aucun artiste trouvé' : 'Aucun artiste'} />
            : <CardGrid>{p.items.map((a) => <ArtistCard key={a.id} artist={a} />)}</CardGrid>}
      <MoreButton shown={p.items.length} total={p.data?.total} loading={p.loading} onClick={p.more} />
    </Page>
  );
}

export function TracksPage() {
  const p = usePaged<Track>('/tracks', 200, 'title');
  const player = usePlayer();
  const removal = useRemoval('titre', p.restart);
  const [busy, setBusy] = useState(false);

  // Lecture aléatoire de toute la bibliothèque (ou du filtre en cours), 500 titres max.
  async function shuffleAll() {
    setBusy(true);
    try {
      const qs = new URLSearchParams({ sort: 'title', pageSize: '500' });
      if (p.q) qs.set('search', p.q);
      const all = await get<Paginated<Track>>(`/tracks?${qs}`);
      player.playTracks(all.items, 0, { shuffle: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <Toolbar title="Tous les titres" total={p.data?.total} search={p.search} setSearch={p.setSearch} sort={p.sort} setSort={p.setSort}
        sorts={[['title', 'Titre'], ['artist', 'Artiste'], ['added', 'Ajout récent']]}
        actions={<>
          <button className="btn-primary" disabled={!p.items.length} onClick={() => player.playTracks(p.items, 0, { shuffle: false })}><Play size={16} fill="currentColor" /> Lire</button>
          <button className="btn-secondary" disabled={!p.items.length || busy} onClick={shuffleAll}><Shuffle size={16} /> Aléatoire</button>
          {removal.button}
        </>} />
      {p.error ? <ErrorState message={p.error} onRetry={p.reload} />
        : p.loading && !p.items.length ? <Spinner />
          : !p.items.length ? <EmptyState icon={ListMusic} title={p.q ? 'Aucun titre trouvé' : 'Aucun titre'} />
            : removal.selected ? <TrackChecklist tracks={p.items} selected={removal.selected} onToggle={removal.toggle} />
              : <TrackList tracks={p.items} onUpdate={(update) => p.setItems((l) => applyUpdate(l, update))} />}
      <MoreButton shown={p.items.length} total={p.data?.total} loading={p.loading} onClick={p.more} />
      {removal.footer}
    </Page>
  );
}
