import { Link } from 'react-router-dom';
import { BookmarkPlus } from 'lucide-react';
import type { ListItem } from '@digomis-videoclub/shared';
import { useApi } from '../lib/hooks';
import { Page } from '../components/Layout';
import { PosterCard, PosterGrid } from '../components/PosterCard';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';

export function ListCard({ item }: { item: ListItem }) {
  return (
    <PosterCard to={item.kind === 'movie' ? `/movies/${item.id}` : `/series/${item.id}`} kind={item.kind} title={item.title} year={item.year}
      posterPath={item.posterPath} progress={item.kind === 'movie' ? item.progress : undefined}
      caption={item.kind === 'series' ? `${item.seasonCount} saison${item.seasonCount > 1 ? 's' : ''}` : undefined} />
  );
}

/** Films et séries que l'utilisateur veut voir. */
export function ListPage() {
  const { data, error, loading, reload } = useApi<{ items: ListItem[] }>('/list');
  return (
    <Page>
      <h1 className="text-2xl font-bold sm:text-3xl">Ma liste</h1>
      <p className="mt-1 text-sm text-zinc-400">Vos films et séries à voir. Un film en sort tout seul une fois vu.</p>
      <div className="mt-6 sm:mt-8">
        {error ? <ErrorState message={error} onRetry={reload} />
          : loading && !data ? <Spinner />
            : !data?.items.length ? (
              <EmptyState icon={BookmarkPlus} title="Votre liste est vide">
                Ouvrez la fiche d’un film ou d’une série, puis touchez « Ma liste ».
                <div className="mt-6"><Link to="/movies" className="btn-primary">Voir les films</Link></div>
              </EmptyState>
            ) : <PosterGrid>{data.items.map((i) => <ListCard key={i.id} item={i} />)}</PosterGrid>}
      </div>
    </Page>
  );
}
