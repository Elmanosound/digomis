// Collections : liste, et détail avec réorganisation pour les admins.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Check, Film, Layers, ListOrdered, Pencil, Trash2, X } from 'lucide-react';
import type { CollectionDetail, CollectionSummary } from '@digomis-videoclub/shared';
import { api, imageUrl } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useSession } from '../lib/auth';
import { Page } from '../components/Layout';
import { Backdrop } from '../components/Backdrop';
import { CollectionCard } from '../components/CollectionCard';
import { PosterCard, PosterGrid } from '../components/PosterCard';
import { RenameDialog } from '../components/RenameDialog';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';

export function CollectionsPage() {
  const { isAdmin } = useSession();
  const { data, error, loading, reload } = useApi<{ collections: CollectionSummary[] }>('/collections');
  return (
    <Page>
      <h1 className="mb-6 text-2xl font-bold sm:text-3xl">Collections</h1>
      {error ? <ErrorState message={error} onRetry={reload} />
        : loading && !data ? <Spinner />
          : !data?.collections.length ? (
            <EmptyState icon={Layers} title="Aucune collection">
              {isAdmin ? (
                <>
                  Regroupez les films d’un même univers : dans « Films », touchez « Organiser », choisissez les films, puis « Collection ».
                  <div className="mt-6"><Link to="/movies" className="btn-primary">Aller aux films</Link></div>
                </>
              ) : 'Un administrateur peut regrouper ici les films d’un même univers.'}
            </EmptyState>
          ) : (
            <PosterGrid>{data.collections.map((c) => <CollectionCard key={c.id} collection={c} />)}</PosterGrid>
          )}
    </Page>
  );
}

export function CollectionPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useSession();
  const { data: c, error, loading, reload, setData } = useApi<CollectionDetail>(`/collections/${id}`);
  const [editing, setEditing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (loading && !c) return <Page><Spinner /></Page>;
  if (error || !c) return <Page><ErrorState message={error ?? 'Collection introuvable'} onRetry={reload} /></Page>;

  /** Affiche tout de suite le résultat ; relit la vraie liste en cas d'échec. */
  async function change(movies: CollectionDetail['movies'], send: () => Promise<unknown>) {
    setFailure(null);
    setData({ ...c!, movies, movieCount: movies.length });
    try {
      await send();
    } catch (err) {
      setFailure((err as Error).message);
      reload();
    }
  }
  function move(i: number, dir: -1 | 1) {
    const movies = [...c!.movies];
    [movies[i], movies[i + dir]] = [movies[i + dir], movies[i]];
    change(movies, () => api('PUT', `/admin/collections/${c!.id}/order`, { movieIds: movies.map((m) => m.id) }));
  }
  const remove = (movieId: string) =>
    change(c.movies.filter((m) => m.id !== movieId), () => api('DELETE', `/admin/collections/${c.id}/movies/${movieId}`));

  async function destroy() {
    if (!confirm(`Supprimer la collection « ${c!.title} » ?\n\nLes films restent dans le Videoclub.`)) return;
    try {
      await api('DELETE', `/admin/collections/${c!.id}`);
      navigate('/collections', { replace: true });
    } catch (err) {
      setFailure((err as Error).message);
    }
  }

  return (
    <div className="relative min-h-dvh">
      <Backdrop path={c.backdropPath} />
      <Page className="relative">
        <div className="pt-[6vh] md:pt-[10vh]">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-brand-400"><Layers size={16} /> Collection</p>
          <h1 className="mt-2 break-words text-3xl font-black tracking-tight sm:text-5xl">{c.title}</h1>
          <p className="mt-3 text-sm text-zinc-300">{c.movieCount} film{c.movieCount > 1 ? 's' : ''}</p>
          {c.overview && <p className="mt-4 max-w-3xl whitespace-pre-line leading-relaxed text-zinc-300">{c.overview}</p>}
          {isAdmin && (
            <div className="mt-6 flex flex-wrap gap-2">
              {c.movies.length > 0 && (
                <button className="btn-secondary" onClick={() => setEditing((e) => !e)}>
                  {editing ? <><Check size={18} /> Terminé</> : <><ListOrdered size={18} /> Ordre des films</>}
                </button>
              )}
              <button className="btn-secondary" onClick={() => setRenaming(true)}><Pencil size={18} /> Modifier</button>
              <button className="btn-secondary text-red-400" onClick={destroy}><Trash2 size={18} /> Supprimer</button>
            </div>
          )}
          {failure && <p className="mt-3 text-sm text-red-400">{failure}</p>}
        </div>

        <div className="mt-10">
          {c.movies.length === 0 ? (
            <EmptyState icon={Film} title="Collection vide">Ajoutez des films depuis la page « Films » ou depuis la fiche d’un film.</EmptyState>
          ) : editing ? (
            <ol className="max-w-2xl divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/60">
              {c.movies.map((m, i) => {
                const poster = imageUrl(m.posterPath, 'w185');
                return (
                  <li key={m.id} className="flex items-center gap-3 p-2">
                    <span className="w-6 text-center text-sm tabular-nums text-zinc-500">{i + 1}</span>
                    <div className="flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded bg-zinc-800">
                      {poster ? <img src={poster} alt="" className="h-full w-full object-cover" /> : <Film size={16} className="text-zinc-600" />}
                    </div>
                    <p className="min-w-0 flex-1 text-sm font-medium">{m.title} {m.year && <span className="text-zinc-500">({m.year})</span>}</p>
                    <div className="flex shrink-0">
                      <button className="btn-ghost p-2.5 disabled:opacity-20" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Monter ${m.title}`}><ArrowUp size={16} /></button>
                      <button className="btn-ghost p-2.5 disabled:opacity-20" disabled={i === c.movies.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre ${m.title}`}><ArrowDown size={16} /></button>
                      <button className="btn-ghost p-2.5 text-red-400" onClick={() => remove(m.id)} aria-label={`Retirer ${m.title} de la collection`}><X size={16} /></button>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <PosterGrid>
              {c.movies.map((m) => (
                <PosterCard key={m.id} to={`/movies/${m.id}`} kind="movie" title={m.title} year={m.year} posterPath={m.posterPath} progress={m.progress} />
              ))}
            </PosterGrid>
          )}
        </div>
      </Page>
      {renaming && (
        <RenameDialog url={`/admin/collections/${c.id}`} title={c.title} overview={c.overview}
          onClose={() => setRenaming(false)} onDone={() => { setRenaming(false); reload(); }} />
      )}
    </div>
  );
}
