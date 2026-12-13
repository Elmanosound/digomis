import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';
import type { CollectionSummary } from '@digomis-videoclub/shared';
import { imageUrl } from '../lib/api';

/** Affiche d'une collection : mosaïque de quatre films, ou la première affiche. */
export function CollectionCard({ collection: c }: { collection: CollectionSummary }) {
  const posters = c.posterPaths.length >= 4 ? c.posterPaths : c.posterPaths.slice(0, 1);
  return (
    <Link to={`/collections/${c.id}`} className="group block">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-zinc-900 ring-1 ring-zinc-800 transition duration-200 group-hover:-translate-y-1 group-hover:ring-2 group-hover:ring-brand-500">
        {posters.length ? (
          <div className={posters.length > 1 ? 'grid h-full grid-cols-2 grid-rows-2' : 'h-full'}>
            {posters.map((p) => <img key={p} src={imageUrl(p, 'w342')!} alt="" loading="lazy" className="h-full w-full object-cover" />)}
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-zinc-800 to-zinc-900 p-3 text-center">
            <Layers className="text-zinc-600" size={32} />
            <span className="line-clamp-3 text-sm font-medium text-zinc-300">{c.title}</span>
          </div>
        )}
        <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-semibold"><Layers size={11} /> {c.movieCount}</span>
      </div>
      <p className="mt-2 truncate text-xs font-medium text-zinc-200 sm:text-sm">{c.title}</p>
      <p className="truncate text-xs text-zinc-500">{c.movieCount} film{c.movieCount > 1 ? 's' : ''}</p>
    </Link>
  );
}
