import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import clsx from 'clsx';
import type { AlbumSummary, ArtistSummary } from '@digomis-music/shared';
import { Cover } from './Cover';

export function CardGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-x-5 sm:gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-7">{children}</div>;
}

export function AlbumCard({ album, onPlay }: { album: AlbumSummary; onPlay?: () => void }) {
  return (
    <div className="group">
      <div className="relative">
        <Link to={`/albums/${album.id}`}>
          <Cover albumId={album.id} hasCover={album.hasCover} className="aspect-square rounded-xl shadow-lg ring-1 ring-white/5 transition group-hover:ring-brand-500/60" />
        </Link>
        {onPlay && (
          <button
            onClick={onPlay}
            aria-label={`Lire ${album.title}`}
            className="absolute bottom-2 right-2 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full bg-brand-500 text-zinc-950 opacity-0 shadow-xl transition group-hover:translate-y-0 group-hover:opacity-100 hover:scale-105 touch:translate-y-0 touch:opacity-95"
          >
            <Play size={20} fill="currentColor" className="ml-0.5" />
          </button>
        )}
      </div>
      <Link to={`/albums/${album.id}`} className="mt-2.5 block truncate text-sm font-semibold hover:underline">{album.title}</Link>
      <Link to={`/artists/${album.artistId}`} className="block truncate text-xs text-zinc-400 hover:underline">
        {album.artistName}{album.year ? ` · ${album.year}` : ''}
      </Link>
    </div>
  );
}

export function ArtistCard({ artist }: { artist: ArtistSummary }) {
  return (
    <Link to={`/artists/${artist.id}`} className="group block text-center">
      <Cover albumId={artist.coverAlbumId} hasCover={Boolean(artist.coverAlbumId)} icon="artist"
        className="mx-auto aspect-square rounded-full shadow-lg ring-1 ring-white/5 transition group-hover:ring-brand-500/60" />
      <p className="mt-3 truncate text-sm font-semibold">{artist.name}</p>
      <p className="text-xs text-zinc-500">{artist.albumCount} album{artist.albumCount > 1 ? 's' : ''}</p>
    </Link>
  );
}

/** Album à cocher, pour en retirer plusieurs d'un coup. */
export function AlbumCheck({ album, checked, onToggle }: { album: AlbumSummary; checked: boolean; onToggle: () => void }) {
  return (
    <label className="relative block cursor-pointer">
      <Cover albumId={album.id} hasCover={album.hasCover} className={clsx('aspect-square rounded-xl transition', checked ? 'ring-4 ring-brand-500' : 'ring-1 ring-white/5')} />
      <input type="checkbox" className="absolute left-2 top-2 h-6 w-6 accent-brand-500" checked={checked} onChange={onToggle} />
      <span className="mt-2.5 block truncate text-sm font-semibold">{album.title}</span>
      <span className="block truncate text-xs text-zinc-400">{album.artistName}</span>
    </label>
  );
}

/** Rangée horizontale de cartes pour l'accueil. */
export function Shelf({ title, to, children }: { title: string; to?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex items-end justify-between">
        <h2 className="text-lg font-bold sm:text-xl">{title}</h2>
        {to && <Link to={to} className="-my-2 py-2 text-sm font-medium text-zinc-400 hover:text-white">Tout afficher</Link>}
      </div>
      <div className="scrollbar-none -mx-4 flex gap-4 overflow-x-auto overscroll-x-contain px-4 pb-2 sm:-mx-1 sm:gap-5 sm:px-1 [&>*]:w-36 [&>*]:shrink-0 sm:[&>*]:w-44">{children}</div>
    </section>
  );
}
