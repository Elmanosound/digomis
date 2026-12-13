// Pages personnelles : recherche, favoris, historique, playlist.
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Heart, History, ListMusic, Pencil, Search, SearchX, Trash2 } from 'lucide-react';
import type { PlaylistDetail, SearchResult, Track } from '@digomis-music/shared';
import { api } from '../lib/api';
import { useSession } from '../lib/auth';
import { applyUpdate } from '../lib/tracks';
import { useApi, useDebounced } from '../lib/hooks';
import { usePlaylists } from '../lib/playlists';
import { formatDuration, plural } from '../lib/format';
import { PlaylistCover } from '../components/Cover';
import { AlbumCard, ArtistCard, CardGrid } from '../components/Cards';
import { TrackList } from '../components/TrackList';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';
import { Page } from '../components/Layout';
import { Hero } from './DetailPages';
import { usePlayAlbum } from './HomePage';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const debounced = useDebounced(q.trim());
  const playAlbum = usePlayAlbum();
  useEffect(() => setQ(params.get('q') ?? ''), [params]);
  useEffect(() => {
    if (debounced !== (params.get('q') ?? '')) setParams(debounced ? { q: debounced } : {}, { replace: true });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, loading, setData } = useApi<SearchResult>(debounced ? `/search?q=${encodeURIComponent(debounced)}` : null);
  const empty = data && !data.artists.length && !data.albums.length && !data.tracks.length;

  return (
    <Page className="space-y-10">
      <label className="relative block max-w-2xl">
        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input autoFocus className="input rounded-full py-3.5 pl-12 text-lg" placeholder="Que voulez-vous écouter ?" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {loading && <Spinner />}
      {debounced && empty && !loading && <EmptyState icon={SearchX} title={`Aucun résultat pour « ${debounced} »`} />}
      {data && !loading && (
        <>
          {data.tracks.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold">Titres</h2>
              <TrackList tracks={data.tracks.slice(0, 10)}
                onUpdate={(update) => setData({ ...data, tracks: applyUpdate(data.tracks, update) })} />
            </section>
          )}
          {data.artists.length > 0 && (
            <section><h2 className="mb-4 text-xl font-bold">Artistes</h2><CardGrid>{data.artists.map((a) => <ArtistCard key={a.id} artist={a} />)}</CardGrid></section>
          )}
          {data.albums.length > 0 && (
            <section><h2 className="mb-4 text-xl font-bold">Albums</h2><CardGrid>{data.albums.map((a) => <AlbumCard key={a.id} album={a} onPlay={() => playAlbum(a)} />)}</CardGrid></section>
          )}
        </>
      )}
    </Page>
  );
}

/** Jusqu'à 4 pochettes différentes, pour la vignette d'un téléchargement. */
const coversOf = (tracks: Track[]) => [...new Set(tracks.filter((t) => t.hasCover).map((t) => t.albumId))].slice(0, 4);

export function FavoritesPage() {
  const { user } = useSession();
  const { data, error, loading, reload, setData } = useApi<{ tracks: Track[] }>('/me/favorites');
  if (loading && !data) return <Page><Spinner /></Page>;
  if (error || !data) return <Page><ErrorState message={error ?? 'Erreur'} onRetry={reload} /></Page>;
  return (
    <Page>
      <Hero
        art={<div className="flex aspect-square items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-indigo-600"><Heart size={72} fill="white" className="text-white" /></div>}
        kicker="Playlist"
        title="Titres favoris"
        meta={plural(data.tracks.length, 'titre')}
        tracks={data.tracks}
        download={{ key: `favorites:${user.id}`, title: 'Titres favoris', subtitle: user.firstName, coverAlbumIds: coversOf(data.tracks) }}
      />
      {data.tracks.length === 0
        ? <EmptyState icon={Heart} title="Aucun favori">Touchez le cœur d’un titre pour le retrouver ici.</EmptyState>
        : <TrackList tracks={data.tracks} onUpdate={(update) => setData({ tracks: applyUpdate(data.tracks, update).filter((t) => t.favorite) })} />}
    </Page>
  );
}

export function HistoryPage() {
  const { data, error, loading, reload, setData } = useApi<{ items: { playedAt: string; track: Track }[] }>('/me/history');
  if (loading && !data) return <Page><Spinner /></Page>;
  if (error || !data) return <Page><ErrorState message={error ?? 'Erreur'} onRetry={reload} /></Page>;
  const tracks = data.items.map((i) => i.track);
  return (
    <Page>
      <h1 className="mb-4 text-2xl font-bold sm:mb-6 sm:text-3xl">Récemment écoutés</h1>
      {tracks.length === 0
        ? <EmptyState icon={History} title="Rien écouté pour l’instant">Les titres écoutés plus de 30 secondes apparaîtront ici.</EmptyState>
        : <TrackList tracks={tracks} onUpdate={(update) => setData({ items: data.items.flatMap((i) => applyUpdate([i.track], update).map((track) => ({ ...i, track }))) })} />}
    </Page>
  );
}

export function PlaylistPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { reload: reloadSidebar } = usePlaylists();
  const { data: p, error, loading, reload, setData } = useApi<PlaylistDetail>(`/me/playlists/${id}`);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');

  if (loading && !p) return <Page><Spinner /></Page>;
  if (error || !p) return <Page><ErrorState message={error ?? 'Playlist introuvable'} onRetry={reload} /></Page>;
  const tracks = p.entries.map((e) => e.track);

  async function remove(index: number) {
    await api('DELETE', `/me/playlists/${p!.id}/entries/${p!.entries[index].entryId}`);
    await Promise.all([reload(), reloadSidebar()]);
  }

  async function move(index: number, dir: -1 | 1) {
    const entries = [...p!.entries];
    const j = index + dir;
    if (j < 0 || j >= entries.length) return;
    [entries[index], entries[j]] = [entries[j], entries[index]];
    setData({ ...p!, entries });
    await api('PUT', `/me/playlists/${p!.id}/order`, { entryIds: entries.map((e) => e.entryId) });
  }

  async function rename(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await api('PATCH', `/me/playlists/${p!.id}`, { name: name.trim() });
    setRenaming(false);
    await Promise.all([reload(), reloadSidebar()]);
  }

  async function destroy() {
    if (!confirm(`Supprimer la playlist « ${p!.name} » ? Les morceaux eux-mêmes ne sont pas supprimés.`)) return;
    await api('DELETE', `/me/playlists/${p!.id}`);
    await reloadSidebar();
    navigate('/');
  }

  return (
    <Page>
      <Hero
        art={<PlaylistCover albumIds={p.coverAlbumIds} className="aspect-square rounded-xl" />}
        kicker="Playlist"
        title={p.name}
        meta={<>
          {plural(p.trackCount, 'titre')}{p.duration > 0 && <> · {formatDuration(p.duration)}</>}
          <span className="flex justify-center gap-1 sm:ml-3 sm:inline-flex sm:align-middle">
            <button className="btn-ghost px-3 py-2 text-xs sm:px-2 sm:py-1" onClick={() => { setName(p.name); setRenaming(true); }}><Pencil size={14} /> Renommer</button>
            <button className="btn-ghost px-3 py-2 text-xs sm:px-2 sm:py-1 text-red-400 hover:bg-red-500/10" onClick={destroy}><Trash2 size={14} /> Supprimer</button>
          </span>
        </>}
        tracks={tracks}
        download={{ key: `playlist:${p.id}`, title: p.name, subtitle: 'Playlist', coverAlbumIds: p.coverAlbumIds }}
      />
      {renaming && (
        <form onSubmit={rename} className="mb-6 flex max-w-md gap-2">
          <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn-primary">OK</button>
          <button type="button" className="btn-ghost" onClick={() => setRenaming(false)}>Annuler</button>
        </form>
      )}
      {tracks.length === 0 ? (
        <EmptyState icon={ListMusic} title="Playlist vide">Ajoutez des titres avec le menu « … » d’un morceau ou d’un album.</EmptyState>
      ) : (
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <TrackList tracks={tracks} onRemove={remove} onMove={move}
              onUpdate={(update) => setData({ ...p, entries: p.entries.flatMap((e) => applyUpdate([e.track], update).map((track) => ({ ...e, track }))) })} />
          </div>
          {/* Réorganisation simple : monter / descendre (dans le menu du titre sur écran tactile) */}
          <ul className="mt-9 w-8 shrink-0 max-md:hidden touch:hidden">
            {p.entries.map((e, i) => (
              <li key={e.entryId} className="flex h-14 flex-col items-center justify-center">
                <button className="text-zinc-600 hover:text-white disabled:opacity-20" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter"><ArrowUp size={14} /></button>
                <button className="text-zinc-600 hover:text-white disabled:opacity-20" disabled={i === p.entries.length - 1} onClick={() => move(i, 1)} aria-label="Descendre"><ArrowDown size={14} /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Page>
  );
}
