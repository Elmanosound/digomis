import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SearchX } from 'lucide-react';
import type { MovieSummary, Paginated, SeriesSummary } from '@digomis-videoclub/shared';
import { useApi, useDebounced } from '../lib/hooks';
import { Page } from '../components/Layout';
import { PosterCard, PosterGrid } from '../components/PosterCard';
import { Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const debounced = useDebounced(q.trim());

  useEffect(() => setQ(params.get('q') ?? ''), [params]);
  useEffect(() => {
    if (debounced !== (params.get('q') ?? '')) setParams(debounced ? { q: debounced } : {}, { replace: true });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  const qs = debounced ? `search=${encodeURIComponent(debounced)}&sort=title&pageSize=40` : null;
  const movies = useApi<Paginated<MovieSummary>>(qs && `/movies?${qs}`);
  const series = useApi<Paginated<SeriesSummary>>(qs && `/series?${qs}`);

  const loading = movies.loading || series.loading;
  const nothing = debounced && !loading && movies.data?.total === 0 && series.data?.total === 0;

  return (
    <Page>
      <label className="relative block max-w-2xl">
        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input autoFocus className="input rounded-xl py-3.5 pl-12 text-lg" placeholder="Titre d’un film ou d’une série…"
          value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      {loading && <Spinner />}
      {nothing && <EmptyState icon={SearchX} title={`Aucun résultat pour « ${debounced} »`} />}

      {!loading && movies.data && movies.data.items.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-xl font-semibold">Films</h2>
          <PosterGrid>
            {movies.data.items.map((m) => (
              <PosterCard key={m.id} to={`/movies/${m.id}`} kind="movie" title={m.title} year={m.year} posterPath={m.posterPath} progress={m.progress} />
            ))}
          </PosterGrid>
        </section>
      )}
      {!loading && series.data && series.data.items.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-xl font-semibold">Séries</h2>
          <PosterGrid>
            {series.data.items.map((s) => (
              <PosterCard key={s.id} to={`/series/${s.id}`} kind="series" title={s.title} year={s.year} posterPath={s.posterPath} />
            ))}
          </PosterGrid>
        </section>
      )}
    </Page>
  );
}
