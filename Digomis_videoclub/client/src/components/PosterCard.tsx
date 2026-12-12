import { Link } from 'react-router-dom';
import { Check, Film, Tv, HelpCircle } from 'lucide-react';
import type { Progress } from '@digomis-videoclub/shared';
import { imageUrl } from '../lib/api';
import { percent } from '../lib/format';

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
}

export function PosterCard({ to, title, year, posterPath, kind, progress, caption, unmatched }: Props) {
  const src = imageUrl(posterPath, 'w342');
  const Icon = kind === 'movie' ? Film : Tv;
  return (
    <Link to={to} className="group block">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-zinc-900 ring-1 ring-zinc-800 transition duration-200 group-hover:-translate-y-1 group-hover:ring-2 group-hover:ring-brand-500">
        {src ? (
          <img src={src} alt={title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-zinc-800 to-zinc-900 p-3 text-center">
            <Icon className="text-zinc-600" size={32} />
            <span className="line-clamp-3 text-sm font-medium text-zinc-300">{title}</span>
          </div>
        )}
        {progress?.completed && (
          <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-white shadow">
            <Check size={14} strokeWidth={3} />
          </span>
        )}
        {unmatched && (
          <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-amber-500/90 p-1 sm:px-2 sm:py-0.5 text-[11px] font-semibold text-zinc-950" title="Fiche TMDB introuvable">
            <HelpCircle size={12} /> <span className="sr-only sm:not-sr-only">À identifier</span>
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
    </Link>
  );
}

export function PosterGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-x-4 sm:gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
      {children}
    </div>
  );
}
