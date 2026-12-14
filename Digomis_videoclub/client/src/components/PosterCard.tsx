import { Link } from 'react-router-dom';
import { Baby, Check, Film, Tv, HelpCircle } from 'lucide-react';
import type { Progress } from '@digomis-videoclub/shared';
import { imageUrl } from '../lib/api';
import { percent } from '../lib/format';
import clsx from 'clsx';

interface Props {
  to: string;
  title: string;
  year: number | null;
  posterPath: string | null;
  kind: 'movie' | 'series';
  progress?: Progress | null;
  caption?: string;
  /** Badge « non identifié » visible des admins. */
  unmatched?: boolean;
  /** Badge « autorisé aux enfants » visible des admins qui organisent. */
  kids?: boolean;
  /** Mode sélection : la carte se coche au lieu d'ouvrir la fiche. */
  selection?: { selected: boolean; onToggle: () => void };
}

export function PosterCard({ to, title, year, posterPath, kind, progress, caption, unmatched, kids, selection }: Props) {
  const src = imageUrl(posterPath, 'w342');
  const Icon = kind === 'movie' ? Film : Tv;
  const card = (
    <>
      <div className={clsx(
        'relative aspect-[2/3] overflow-hidden rounded-xl bg-zinc-900 transition duration-200',
        selection?.selected ? 'ring-3 ring-brand-500' : 'ring-1 ring-zinc-800 group-hover:-translate-y-1 group-hover:ring-2 group-hover:ring-brand-500',
      )}>
        {src ? (
          <img src={src} alt={title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-zinc-800 to-zinc-900 p-3 text-center">
            <Icon className="text-zinc-600" size={32} />
            <span className="line-clamp-3 text-sm font-medium text-zinc-300">{title}</span>
          </div>
        )}
        {selection && (
          <span className={clsx('absolute right-1.5 top-1.5 z-[1] flex h-7 w-7 items-center justify-center rounded-full border-2 shadow', selection.selected ? 'border-brand-500 bg-brand-600 text-white' : 'border-white/80 bg-black/60')}>
            {selection.selected && <Check size={16} strokeWidth={3} />}
          </span>
        )}
        {progress?.completed && !selection && (
          <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-white shadow">
            <Check size={14} strokeWidth={3} />
          </span>
        )}
        {unmatched && (
          <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-amber-500/90 p-1 sm:px-2 sm:py-0.5 text-[11px] font-semibold text-zinc-950" title="Fiche TMDB introuvable">
            <HelpCircle size={12} /> <span className="sr-only sm:not-sr-only">À identifier</span>
          </span>
        )}
        {kids && (
          <span className="absolute bottom-1.5 left-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-sky-500 text-white shadow" title="Autorisé aux enfants">
            <Baby size={16} aria-label="Autorisé aux enfants" />
          </span>
        )}
        {progress && !progress.completed && progress.position > 15 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-zinc-800/80">
            <div className="h-full bg-brand-500" style={{ width: `${percent(progress.position, progress.duration)}%` }} />
          </div>
        )}
      </div>
      <p className="mt-2 truncate text-xs font-medium sm:text-sm text-zinc-200">{title}</p>
      <p className="truncate text-xs text-zinc-500">{caption ?? year ?? ' '}</p>
    </>
  );
  if (!selection) return <Link to={to} className="group block">{card}</Link>;
  return (
    <button type="button" aria-pressed={selection.selected} aria-label={title} onClick={selection.onToggle} className="group block w-full min-w-0 text-left">
      {card}
    </button>
  );
}

export function PosterGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-x-4 sm:gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
      {children}
    </div>
  );
}
