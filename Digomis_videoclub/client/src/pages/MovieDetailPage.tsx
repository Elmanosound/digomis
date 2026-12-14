import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Baby, Check, Eye, EyeOff, Layers, Pencil, Play, RotateCcw, Star, Subtitles, Trash2, Tv, Wand2 } from 'lucide-react';
import type { FileRef, MovieDetail } from '@digomis-videoclub/shared';
import { useApi } from '../lib/hooks';
import { useSession } from '../lib/auth';
import { api, imageUrl } from '../lib/api';
import { formatBytes, formatDate, formatRemaining, formatRuntime, percent } from '../lib/format';
import { Backdrop } from '../components/Backdrop';
import { MatchModal } from '../components/MatchModal';
import { RemoveDialog } from '../components/RemoveDialog';
import { SeriesDialog } from '../components/SeriesDialog';
import { CollectionDialog } from '../components/CollectionDialog';
import { KidsDialog } from '../components/KidsDialog';
import { ListButton } from '../components/ListButton';
import { RenameDialog } from '../components/RenameDialog';
import { ErrorState, Spinner } from '../components/Spinner';
import { Page } from '../components/Layout';

export function MovieDetailPage() {
  const { id } = useParams();
  const { data: m, error, loading, reload } = useApi<MovieDetail>(`/movies/${id}`);
  const { isAdmin, config } = useSession();
  const [matching, setMatching] = useState(false);
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'series' | 'collection' | 'rename' | 'remove' | 'kids' | null>(null);
  const refs = useMemo<FileRef[]>(() => (id ? [{ kind: 'movie', id }] : []), [id]);

  if (loading && !m) return <Page><Spinner /></Page>;
  if (error || !m) return <Page><ErrorState message={error ?? 'Film introuvable'} onRetry={reload} /></Page>;

  const p = m.progress;
  const resumable = p && !p.completed && p.position > 15;
  const poster = imageUrl(m.posterPath, 'w500');

  async function toggleWatched() {
    await api('POST', `/progress/movie/${m!.id}/watched`, { watched: !p?.completed });
    reload();
  }

  return (
    <div className="relative min-h-dvh">
      <Backdrop path={m.backdropPath} />
      <Page className="relative">
        <div className="flex flex-col gap-6 pt-[6vh] md:flex-row md:gap-8 md:pt-[12vh]">
          <div className="w-40 shrink-0 self-center md:w-64 md:self-start">
            <div className="aspect-[2/3] overflow-hidden rounded-2xl bg-zinc-900 shadow-2xl ring-1 ring-white/10">
              {poster && <img src={poster} alt={m.title} className="h-full w-full object-cover" />}
            </div>
          </div>

          <div className="max-w-3xl">
            <h1 className="break-words text-center text-3xl font-black md:text-left tracking-tight sm:text-5xl">{m.title}</h1>
            {m.originalTitle && <p className="mt-1 text-center text-zinc-400 italic md:text-left">{m.originalTitle}</p>}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 md:justify-start gap-y-2 text-sm text-zinc-300">
              {m.year && <span>{m.year}</span>}
              {formatRuntime(m.runtime) && <span>{formatRuntime(m.runtime)}</span>}
              {m.rating && (
                <span className="flex items-center gap-1"><Star size={14} className="fill-amber-400 text-amber-400" /> {m.rating.toFixed(1)}</span>
              )}
              {m.genres.map((g) => (
                <Link key={g} to={`/movies?genre=${encodeURIComponent(g)}`} className="rounded-full border border-zinc-700 px-2.5 py-0.5 hover:border-zinc-500">{g}</Link>
              ))}
            </div>

            {m.tagline && <p className="mt-6 text-lg text-zinc-300 italic">« {m.tagline} »</p>}
            <p className="mt-4 leading-relaxed text-zinc-300">
              {m.overview ?? (m.matched ? 'Pas de résumé.' : 'Ce film n’a pas encore été identifié sur TMDB.')}
            </p>

            {resumable && (
              <div className="mt-6 max-w-sm">
                <div className="h-1 overflow-hidden rounded-full bg-zinc-800">
                  <div className="h-full bg-brand-500" style={{ width: `${percent(p.position, p.duration)}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-zinc-400">{formatRemaining(p.position, p.duration)}</p>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-2 sm:gap-3">
              <Link to={`/watch/movie/${m.id}`} className="btn-light w-full sm:w-auto">
                <Play size={18} fill="currentColor" /> {resumable ? 'Reprendre' : 'Lecture'}
              </Link>
              {resumable && (
                <Link to={`/watch/movie/${m.id}?restart=1`} className="btn-secondary flex-1 whitespace-nowrap sm:flex-none"><RotateCcw size={18} /> Depuis le début</Link>
              )}
              <ListButton kind="movie" id={m.id} inList={m.inList} />
              <button className="btn-secondary flex-1 whitespace-nowrap sm:flex-none" onClick={toggleWatched}>
                {p?.completed ? <><EyeOff size={18} /> Marquer non vu</> : <><Eye size={18} /> Marquer vu</>}
              </button>
              {isAdmin && config.tmdbEnabled && (
                <button className="btn-secondary" onClick={() => setMatching(true)}><Wand2 size={18} /> Corriger la fiche</button>
              )}
            </div>
            {isAdmin && (
              <div className="-mx-3 mt-2 flex flex-wrap gap-x-1 text-sm">
                <button className="btn-ghost" onClick={() => setDialog('rename')}><Pencil size={16} /> Renommer</button>
                <button className="btn-ghost" onClick={() => setDialog('series')}><Tv size={16} /> Ranger dans une série</button>
                <button className="btn-ghost" onClick={() => setDialog('collection')}><Layers size={16} /> Ajouter à une collection</button>
                <button className="btn-ghost" onClick={() => setDialog('kids')}><Baby size={16} className={m.kidsAllowed ? 'text-sky-400' : ''} /> Enfants : {m.kidsAllowed ? 'autorisé' : 'non autorisé'}</button>
                <button className="btn-ghost text-red-400 hover:bg-red-500/10" onClick={() => setDialog('remove')}><Trash2 size={16} /> Retirer</button>
              </div>
            )}

            <dl className="mt-8 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm sm:mt-10 sm:grid-cols-2 sm:gap-x-8">
              {m.collections.length > 0 && (
                <>
                  <dt className="flex items-center gap-1.5 text-zinc-500"><Layers size={14} /> Collection{m.collections.length > 1 ? 's' : ''}</dt>
                  <dd className="flex flex-wrap gap-x-3 gap-y-1">
                    {m.collections.map((c) => <Link key={c.id} to={`/collections/${c.id}`} className="text-brand-400 hover:underline">{c.title}</Link>)}
                  </dd>
                </>
              )}
              {m.releaseDate && (<><dt className="text-zinc-500">Sortie</dt><dd>{formatDate(m.releaseDate)}</dd></>)}
              {m.subtitles.length > 0 && (
                <>
                  <dt className="flex items-center gap-1.5 text-zinc-500"><Subtitles size={14} /> Sous-titres</dt>
                  <dd>{m.subtitles.map((s) => s.label).join(', ')}</dd>
                </>
              )}
              <dt className="text-zinc-500">Fichier</dt>
              <dd className="break-all text-zinc-400">{m.fileName} · {formatBytes(m.fileSize)}</dd>
              {p?.completed && (<><dt className="text-zinc-500">Statut</dt><dd className="flex items-center gap-1 text-brand-400"><Check size={14} /> Vu</dd></>)}
            </dl>
          </div>
        </div>
      </Page>

      {dialog === 'rename' && (
        <RenameDialog url={`/admin/movies/${m.id}`} title={m.title} year={m.year}
          onClose={() => setDialog(null)} onDone={() => { setDialog(null); reload(); }} />
      )}
      {dialog === 'remove' && (
        <RemoveDialog title={`Retirer « ${m.title} » ?`} files={refs} onClose={() => setDialog(null)} onDone={() => navigate('/movies', { replace: true })} />
      )}
      {dialog === 'kids' && (
        <KidsDialog what={`« ${m.title} »`} movieIds={[m.id]} onClose={() => setDialog(null)} onDone={() => { setDialog(null); reload(); }} />
      )}
      {dialog === 'series' && (
        <SeriesDialog files={refs} onClose={() => setDialog(null)} onDone={(sid) => navigate(`/series/${sid}`, { replace: true })} />
      )}
      {dialog === 'collection' && (
        <CollectionDialog movieIds={[m.id]} onClose={() => setDialog(null)} onDone={() => { setDialog(null); reload(); }} />
      )}
      {matching && (
        <MatchModal type="movie" itemId={m.id} initialQuery={m.title} initialYear={m.year}
          onClose={() => setMatching(false)} onMatched={() => { setMatching(false); reload(); }} />
      )}
    </div>
  );
}
