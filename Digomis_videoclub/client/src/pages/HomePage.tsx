import { Link } from 'react-router-dom';
import { Clapperboard, Info, Play } from 'lucide-react';
import type { HomeData } from '@digomis-videoclub/shared';
import { useApi } from '../lib/hooks';
import { useSession } from '../lib/auth';
import { imageUrl } from '../lib/api';
import { formatRemaining, formatRuntime, percent } from '../lib/format';
import { Backdrop } from '../components/Backdrop';
import { Row } from '../components/Row';
import { PosterCard } from '../components/PosterCard';
import { CollectionCard } from '../components/CollectionCard';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';
import { Page } from '../components/Layout';
import { ListCard } from './ListPage';

export function HomePage() {
  const { data, error, loading, reload } = useApi<HomeData>('/home');
  const { isAdmin, isChild } = useSession();

  if (loading && !data) return <Page><Spinner /></Page>;
  if (error || !data) return <Page><ErrorState message={error ?? 'Erreur'} onRetry={reload} /></Page>;

  const empty = data.recentMovies.length === 0 && data.recentSeries.length === 0;
  if (empty) {
    return (
      <Page>
        <EmptyState icon={Clapperboard} title={isChild ? 'Rien à regarder pour l’instant' : 'Votre videoclub est vide'}>
          {isChild ? 'Demande à un parent de choisir des films pour toi.' : isAdmin ? (
            <>
              Ajoutez un dossier de films ou de séries du NAS pour commencer.
              <div className="mt-6">
                <Link to="/admin/libraries" className="btn-primary">Ajouter une bibliothèque</Link>
              </div>
            </>
          ) : (
            'Un administrateur doit d’abord ajouter des dossiers de films ou de séries.'
          )}
        </EmptyState>
      </Page>
    );
  }

  const f = data.featured;

  return (
    <div className="relative pb-16">
      {f ? (
        <section className="relative flex min-h-[70svh] items-end px-4 pb-10 pt-24 sm:min-h-[75vh] sm:pb-16 sm:pt-28 sm:px-8">
          <Backdrop path={f.backdropPath} tall />
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-brand-400">À l’affiche</p>
            <h1 className="mt-2 break-words text-3xl font-black tracking-tight sm:text-6xl">{f.title}</h1>
            <p className="mt-3 flex flex-wrap gap-x-3 text-sm text-zinc-300">
              {f.year && <span>{f.year}</span>}
              {formatRuntime(f.runtime) && <span>{formatRuntime(f.runtime)}</span>}
              {f.genres.slice(0, 3).join(' · ') && <span>{f.genres.slice(0, 3).join(' · ')}</span>}
            </p>
            <p className="mt-4 line-clamp-3 text-sm text-zinc-300 sm:text-lg">{f.overview}</p>
            <div className="mt-6 flex gap-3">
              <Link to={`/watch/movie/${f.id}`} className="btn-light flex-1 sm:flex-none"><Play size={18} fill="currentColor" /> Lecture</Link>
              <Link to={`/movies/${f.id}`} className="btn-secondary flex-1 sm:flex-none"><Info size={18} /> Plus d’infos</Link>
            </div>
          </div>
        </section>
      ) : (
        <div className="h-24" />
      )}

      <div className="relative space-y-8 sm:space-y-10">
        {data.continueWatching.length > 0 && (
          <Row title="Reprendre la lecture">
            {data.continueWatching.map((c) => {
              const img = imageUrl(c.imagePath, 'w500');
              return (
                <Link key={`${c.kind}-${c.id}`} to={`/watch/${c.kind}/${c.id}`} className="group w-60 shrink-0 sm:w-72">
                  <div className="relative aspect-video overflow-hidden rounded-xl bg-zinc-900 ring-1 ring-zinc-800 transition group-hover:ring-2 group-hover:ring-brand-500">
                    {img && <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" />}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition group-hover:opacity-100 touch:bg-transparent touch:opacity-90">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-zinc-900">
                        <Play size={20} fill="currentColor" className="ml-0.5" />
                      </span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-zinc-800/80">
                      <div className="h-full bg-brand-500" style={{ width: `${percent(c.progress.position, c.progress.duration)}%` }} />
                    </div>
                  </div>
                  <p className="mt-2 truncate text-sm font-medium">{c.title}</p>
                  <p className="truncate text-xs text-zinc-500">
                    {c.subtitle ? `${c.subtitle} · ` : ''}{formatRemaining(c.progress.position, c.progress.duration)}
                  </p>
                </Link>
              );
            })}
          </Row>
        )}

        {data.myList.length > 0 && (
          <Row title="Ma liste" seeAll="/list">
            {data.myList.map((i) => <div key={i.id} className="w-28 shrink-0 sm:w-44"><ListCard item={i} /></div>)}
          </Row>
        )}

        {data.recentMovies.length > 0 && (
          <Row title="Films ajoutés récemment" seeAll="/movies">
            {data.recentMovies.map((m) => (
              <div key={m.id} className="w-28 shrink-0 sm:w-44">
                <PosterCard to={`/movies/${m.id}`} kind="movie" title={m.title} year={m.year}
                  posterPath={m.posterPath} progress={m.progress} unmatched={isAdmin && !m.matched} />
              </div>
            ))}
          </Row>
        )}

        {data.collections.length > 0 && (
          <Row title="Collections" seeAll="/collections">
            {data.collections.map((c) => (
              <div key={c.id} className="w-28 shrink-0 sm:w-44"><CollectionCard collection={c} /></div>
            ))}
          </Row>
        )}

        {data.recentSeries.length > 0 && (
          <Row title="Séries" seeAll="/series">
            {data.recentSeries.map((s) => (
              <div key={s.id} className="w-28 shrink-0 sm:w-44">
                <PosterCard to={`/series/${s.id}`} kind="series" title={s.title} year={s.year} posterPath={s.posterPath}
                  caption={`${s.seasonCount} saison${s.seasonCount > 1 ? 's' : ''}`} unmatched={isAdmin && !s.matched} />
              </div>
            ))}
          </Row>
        )}
      </div>
    </div>
  );
}
