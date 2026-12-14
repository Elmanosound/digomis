import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Baby, CheckCheck, Film, Layers, ListChecks, Search, Tv } from 'lucide-react';
import clsx from 'clsx';
import type { FileRef, MovieSummary, Paginated, SeriesSummary } from '@digomis-videoclub/shared';
import { useApi, useDebounced } from '../lib/hooks';
import { useSession } from '../lib/auth';
import { Page } from '../components/Layout';
import { PosterCard, PosterGrid } from '../components/PosterCard';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';
import { toggleAll } from '../components/FolderChecklist';
import { KidsDialog } from '../components/KidsDialog';
import { RemoveDialog } from '../components/RemoveDialog';
import { SelectionBar } from '../components/SelectionBar';
import { SeriesDialog } from '../components/SeriesDialog';
import { CollectionDialog } from '../components/CollectionDialog';

const SORTS = [
  { value: 'added', label: 'Ajout récent' },
  { value: 'title', label: 'Titre' },
  { value: 'year', label: 'Année' },
  { value: 'rating', label: 'Note' },
];

const PAGE_SIZE = 60;

/** Grille filtrable des films ou des séries. */
export function CatalogPage({ type }: { type: 'movies' | 'series' }) {
  const { isAdmin, isChild } = useSession();
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort') ?? 'added';
  const genre = params.get('genre') ?? '';
  const kids = (isAdmin && params.get('kids')) || '';
  const [search, setSearch] = useState(params.get('search') ?? '');
  const debounced = useDebounced(search);
  const [page, setPage] = useState(1);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  useEffect(() => update('search', debounced), [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setPage(1), [type, sort, genre, kids, debounced]);

  const query = new URLSearchParams({ sort, page: String(page), pageSize: String(PAGE_SIZE) });
  if (genre) query.set('genre', genre);
  if (kids) query.set('kids', kids);
  if (debounced) query.set('search', debounced);

  const { data, error, loading, reload } = useApi<Paginated<MovieSummary | SeriesSummary>>(`/${type}?${query}`);
  const genres = useApi<{ movies: string[]; series: string[] }>('/genres');
  const genreList = type === 'movies' ? genres.data?.movies : genres.data?.series;

  // Pagination « charger plus » : on cumule les pages déjà vues.
  const [items, setItems] = useState<(MovieSummary | SeriesSummary)[]>([]);
  useEffect(() => {
    if (!data) return;
    setItems((prev) => (data.page === 1 ? data.items : [...prev, ...data.items]));
  }, [data]);

  const isMovies = type === 'movies';
  const filtered = Boolean(genre || kids || debounced);

  // Organiser (admins) : choisir des titres, même en changeant de filtre, puis les regrouper ou les retirer.
  const navigate = useNavigate();
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [dialog, setDialog] = useState<'series' | 'collection' | 'remove' | 'kids' | null>(null);
  const ids = useMemo(() => [...(selected ?? [])], [selected]);
  const refs = useMemo<FileRef[]>(() => ids.map((id) => ({ kind: 'movie', id })), [ids]);
  const toggle = (...list: string[]) => setSelected((s) => toggleAll(s ?? new Set(), list));
  useEffect(() => {
    setSelected(null);
    setDialog(null);
  }, [type]);

  /** Après un retrait ou un changement d'autorisation : relit la liste depuis le début. */
  function refresh() {
    setDialog(null);
    if (page === 1) reload();
    else setPage(1);
  }

  return (
    <Page>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{isMovies ? 'Films' : 'Séries'}</h1>
          {data && <p className="mt-1 text-sm text-zinc-500">{data.total} titre{data.total > 1 ? 's' : ''}</p>}
        </div>
        {isAdmin && (items.length > 0 || selected) && (selected ? (
          <button className="btn-secondary py-2 sm:order-last" onClick={() => toggle(...items.map((i) => i.id))}><CheckCheck size={18} /> Tout</button>
        ) : (
          <button className="btn-secondary py-2 sm:order-last" onClick={() => setSelected(new Set())}><ListChecks size={18} /> Organiser</button>
        ))}
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <label className={clsx('relative flex-1 sm:flex-none', isAdmin && (selected || kids) && 'max-sm:basis-full')}>
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input className="input w-full py-2 sm:w-56 pl-9" placeholder="Filtrer…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          {isAdmin && (selected || kids) && (
            <select className="input w-auto min-w-0 py-2 max-sm:flex-1" aria-label="Autorisation pour les enfants" value={kids} onChange={(e) => update('kids', e.target.value)}>
              <option value="">Enfants : tous</option>
              <option value="1">Autorisés</option>
              <option value="0">Non autorisés</option>
            </select>
          )}
          <select className="input w-auto min-w-0 py-2 max-sm:flex-1" value={sort} onChange={(e) => update('sort', e.target.value)}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {genreList && genreList.length > 0 && (
        <div className="scrollbar-none -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <button className={clsx('chip shrink-0', !genre && 'chip-active')} onClick={() => update('genre', '')}>Tous</button>
          {genreList.map((g) => (
            <button key={g} className={clsx('chip shrink-0', genre === g && 'chip-active')} onClick={() => update('genre', g)}>{g}</button>
          ))}
        </div>
      )}

      <div className="mt-6 sm:mt-8">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && items.length === 0 ? (
          <Spinner />
        ) : items.length === 0 ? (
          <EmptyState icon={isMovies ? Film : Tv} title={filtered ? 'Aucun résultat' : isMovies ? 'Aucun film' : 'Aucune série'}>
            {filtered ? 'Essayez un autre filtre.' : isChild ? 'Demande à un parent d’en choisir pour toi.' : 'Ajoutez une bibliothèque depuis le menu « Bibliothèques ».'}
          </EmptyState>
        ) : (
          <>
            <PosterGrid>
              {items.map((item) =>
                isMovies ? (
                  <PosterCard key={item.id} to={`/movies/${item.id}`} kind="movie" title={item.title} year={item.year}
                    posterPath={item.posterPath} progress={(item as MovieSummary).progress} unmatched={isAdmin && !item.matched} kids={Boolean(selected) && item.kidsAllowed}
                    selection={selected ? { selected: selected.has(item.id), onToggle: () => toggle(item.id) } : undefined} />
                ) : (
                  <PosterCard key={item.id} to={`/series/${item.id}`} kind="series" title={item.title} year={item.year}
                    posterPath={item.posterPath} unmatched={isAdmin && !item.matched} kids={Boolean(selected) && item.kidsAllowed}
                    selection={selected ? { selected: selected.has(item.id), onToggle: () => toggle(item.id) } : undefined}
                    caption={`${(item as SeriesSummary).seasonCount} saison${(item as SeriesSummary).seasonCount > 1 ? 's' : ''} · ${(item as SeriesSummary).episodeCount} ép.`} />
                ),
              )}
            </PosterGrid>
            {data && items.length < data.total && (
              <div className="mt-10 flex justify-center">
                <button className="btn-secondary" disabled={loading} onClick={() => setPage((p) => p + 1)}>
                  {loading ? 'Chargement…' : 'Afficher plus'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {selected && (
        <SelectionBar count={ids.length} onCancel={() => setSelected(null)} onRemove={() => setDialog('remove')}>
          <button className="btn-secondary" disabled={!ids.length} onClick={() => setDialog('kids')}><Baby size={16} /> Enfants</button>
          {isMovies && (
            <>
              <button className="btn-secondary" disabled={!ids.length} onClick={() => setDialog('series')}><Tv size={16} /> En série</button>
              <button className="btn-primary" disabled={!ids.length} onClick={() => setDialog('collection')}><Layers size={16} /> Collection</button>
            </>
          )}
        </SelectionBar>
      )}
      {dialog === 'remove' && (
        <RemoveDialog title={isMovies ? `Retirer ${ids.length} film${ids.length > 1 ? 's' : ''} ?` : `Retirer ${ids.length} série${ids.length > 1 ? 's' : ''}, avec tous les épisodes ?`}
          {...(isMovies ? { files: refs } : { seriesIds: ids })} onClose={() => setDialog(null)} onDone={() => { setSelected(null); refresh(); }} />
      )}
      {dialog === 'kids' && (
        <KidsDialog what={isMovies ? `${ids.length} film${ids.length > 1 ? 's' : ''}` : `${ids.length} série${ids.length > 1 ? 's' : ''}`}
          {...(isMovies ? { movieIds: ids } : { seriesIds: ids })} onClose={() => setDialog(null)} onDone={() => { setSelected(new Set()); refresh(); }} />
      )}
      {dialog === 'series' && <SeriesDialog files={refs} onClose={() => setDialog(null)} onDone={(id) => navigate(`/series/${id}`)} />}
      {dialog === 'collection' && <CollectionDialog movieIds={ids} onClose={() => setDialog(null)} onDone={(id) => navigate(`/collections/${id}`)} />}
    </Page>
  );
}
