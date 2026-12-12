import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Play, Star, Tv, Wand2 } from 'lucide-react';
import clsx from 'clsx';
import type { SeriesDetail } from '@digomis-videoclub/shared';
import { useApi } from '../lib/hooks';
import { useSession } from '../lib/auth';
import { api, imageUrl } from '../lib/api';
import { episodeCode, formatRuntime, percent, seasonLabel } from '../lib/format';
import { Backdrop } from '../components/Backdrop';
import { MatchModal } from '../components/MatchModal';
import { ErrorState, Spinner } from '../components/Spinner';
import { Page } from '../components/Layout';

export function SeriesDetailPage() {
  const { id } = useParams();
  const { data: s, error, loading, reload } = useApi<SeriesDetail>(`/series/${id}`);
  const { isAdmin, config } = useSession();
  const [season, setSeason] = useState<number | null>(null);
  const [matching, setMatching] = useState(false);

  // Saison affichée par défaut : celle du prochain épisode à voir.
  useEffect(() => {
    if (s && season === null) setSeason(s.nextUp?.seasonNumber ?? s.seasons[0]?.seasonNumber ?? null);
  }, [s, season]);

  if (loading && !s) return <Page><Spinner /></Page>;
  if (error || !s) return <Page><ErrorState message={error ?? 'Série introuvable'} onRetry={reload} /></Page>;

  const current = s.seasons.find((x) => x.seasonNumber === season) ?? s.seasons[0];
  const poster = imageUrl(s.posterPath, 'w500');

  async function toggleWatched(episodeId: string, watched: boolean) {
    await api('POST', `/progress/episode/${episodeId}/watched`, { watched });
    reload();
  }

  return (
    <div className="relative min-h-dvh">
      <Backdrop path={s.backdropPath} />
      <Page className="relative">
        <div className="flex flex-col gap-6 pt-[6vh] md:flex-row md:gap-8 md:pt-[12vh]">
          <div className="w-40 shrink-0 self-center md:w-64 md:self-start">
            <div className="aspect-[2/3] overflow-hidden rounded-2xl bg-zinc-900 shadow-2xl ring-1 ring-white/10">
              {poster ? <img src={poster} alt={s.title} className="h-full w-full object-cover" />
                : <div className="flex h-full items-center justify-center"><Tv size={40} className="text-zinc-600" /></div>}
            </div>
          </div>
          <div className="max-w-3xl">
            <h1 className="break-words text-center text-3xl font-black md:text-left tracking-tight sm:text-5xl">{s.title}</h1>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 md:justify-start gap-y-2 text-sm text-zinc-300">
              {s.year && <span>{s.year}</span>}
              <span>{s.seasonCount} saison{s.seasonCount > 1 ? 's' : ''} · {s.episodeCount} épisodes</span>
              {s.rating && <span className="flex items-center gap-1"><Star size={14} className="fill-amber-400 text-amber-400" /> {s.rating.toFixed(1)}</span>}
              {s.genres.map((g) => (
                <Link key={g} to={`/series?genre=${encodeURIComponent(g)}`} className="rounded-full border border-zinc-700 px-2.5 py-0.5 hover:border-zinc-500">{g}</Link>
              ))}
            </div>
            <p className="mt-6 leading-relaxed text-zinc-300">
              {s.overview ?? (s.matched ? 'Pas de résumé.' : 'Cette série n’a pas encore été identifiée sur TMDB.')}
            </p>
            <div className="mt-6 flex flex-wrap gap-2 sm:gap-3">
              {s.nextUp && (
                <Link to={`/watch/episode/${s.nextUp.id}`} className="btn-light w-full sm:w-auto">
                  <Play size={18} fill="currentColor" /> {episodeCode(s.nextUp.seasonNumber, s.nextUp.episodeNumber)}
                  {s.nextUp.title && <span className="max-w-48 truncate font-normal">· {s.nextUp.title}</span>}
                </Link>
              )}
              {isAdmin && config.tmdbEnabled && (
                <button className="btn-secondary" onClick={() => setMatching(true)}><Wand2 size={18} /> Corriger la fiche</button>
              )}
            </div>
          </div>
        </div>

        {/* Saisons */}
        <div className="mt-10 sm:mt-14">
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0 border-zinc-800">
            {s.seasons.map((x) => (
              <button
                key={x.seasonNumber}
                onClick={() => setSeason(x.seasonNumber)}
                className={clsx(
                  '-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition',
                  x.seasonNumber === current?.seasonNumber ? 'border-brand-500 text-white' : 'border-transparent text-zinc-400 hover:text-white',
                )}
              >
                {seasonLabel(x.seasonNumber)}
              </button>
            ))}
          </div>

          <ul className="mt-4 space-y-2 sm:mt-6 sm:space-y-3">
            {current?.episodes.map((e) => {
              const still = imageUrl(e.stillPath, 'w500') ?? imageUrl(s.backdropPath, 'w500');
              const p = e.progress;
              return (
                <li key={e.id} className="group -mx-2 flex gap-3 rounded-xl p-2 sm:mx-0 sm:gap-4 transition hover:bg-zinc-900/80">
                  <Link to={`/watch/episode/${e.id}`} className="relative aspect-video w-32 shrink-0 self-start overflow-hidden rounded-lg bg-zinc-900 sm:w-56">
                    {still && <img src={still} alt="" loading="lazy" className="h-full w-full object-cover" />}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition group-hover:opacity-100 touch:bg-transparent touch:opacity-90">
                      <Play size={28} fill="white" className="text-white" />
                    </div>
                    {p && !p.completed && p.position > 15 && (
                      <div className="absolute inset-x-0 bottom-0 h-1 bg-zinc-800/80">
                        <div className="h-full bg-brand-500" style={{ width: `${percent(p.position, p.duration)}%` }} />
                      </div>
                    )}
                  </Link>
                  <div className="min-w-0 flex-1 sm:py-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium sm:text-base">
                        <span className="text-zinc-500">{e.episodeNumber}.</span> {e.title ?? `Épisode ${e.episodeNumber}`}
                      </p>
                      <button
                        onClick={() => toggleWatched(e.id, !p?.completed)}
                        title={p?.completed ? 'Marquer non vu' : 'Marquer vu'}
                        aria-label={p?.completed ? 'Marquer non vu' : 'Marquer vu'}
                        className={clsx(
                          'flex h-9 w-9 shrink-0 sm:h-7 sm:w-7 items-center justify-center rounded-full border transition',
                          p?.completed ? 'border-brand-500 bg-brand-600 text-white' : 'border-zinc-700 text-zinc-600 hover:border-zinc-400 hover:text-zinc-300',
                        )}
                      >
                        <Check size={14} strokeWidth={3} />
                      </button>
                    </div>
                    <p className="text-xs text-zinc-500">{[formatRuntime(e.runtime), e.airDate?.slice(0, 4)].filter(Boolean).join(' · ')}</p>
                    <p className="mt-1.5 line-clamp-2 break-words text-xs text-zinc-400 sm:text-sm">{e.overview ?? e.fileName}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </Page>

      {matching && (
        <MatchModal type="series" itemId={s.id} initialQuery={s.title} initialYear={s.year}
          onClose={() => setMatching(false)} onMatched={() => { setMatching(false); reload(); }} />
      )}
    </div>
  );
}
