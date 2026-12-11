import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ListEnd, ListPlus, ListStart, MoreHorizontal, Pause, Play, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import type { Track } from '@digomis-music/shared';
import { api } from '../lib/api';
import { usePlayer } from '../lib/player';
import { useToast } from '../lib/toast';
import { formatTime } from '../lib/format';
import { Cover } from './Cover';
import { AddToPlaylistModal } from './AddToPlaylistModal';

interface Props {
  tracks: Track[];
  /** Affiche la pochette et l'album (listes mélangées) ou le n° de piste (album). */
  variant?: 'album' | 'mixed';
  /** Suppression d'une ligne (playlists). */
  onRemove?: (index: number) => void;
  /** Mise à jour locale après un changement de favori. */
  onFavoriteChange?: (trackId: string, favorite: boolean) => void;
}

export function TrackList({ tracks, variant = 'mixed', onRemove, onFavoriteChange }: Props) {
  const player = usePlayer();
  const notify = useToast();
  const [menu, setMenu] = useState<number | null>(null);
  const [addTo, setAddTo] = useState<Track[] | null>(null);
  const multiDisc = variant === 'album' && new Set(tracks.map((t) => t.discNumber ?? 1)).size > 1;

  async function toggleFavorite(t: Track) {
    const favorite = !t.favorite;
    await api('PUT', `/me/favorites/${t.id}`, { favorite });
    player.patchTrack(t.id, { favorite });
    onFavoriteChange?.(t.id, favorite);
  }

  let lastDisc: number | null = null;

  return (
    <div className="text-sm">
      <div className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 border-b border-zinc-800/80 px-3 pb-2 text-xs font-medium uppercase tracking-wider text-zinc-500 md:grid-cols-[2.5rem_1fr_1fr_auto]">
        <span className="text-center">#</span>
        <span>Titre</span>
        <span className="hidden md:block">{variant === 'mixed' ? 'Album' : ''}</span>
        <span className="w-28 pr-9 text-right">Durée</span>
      </div>
      <ul className="mt-2">
        {tracks.map((t, i) => {
          const isCurrent = player.current?.id === t.id;
          const disc = t.discNumber ?? 1;
          const discHeader = multiDisc && disc !== lastDisc ? (lastDisc = disc) : null;
          return (
            <li key={`${t.id}-${i}`}>
              {discHeader !== null && <p className="px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider text-zinc-500">Disque {discHeader}</p>}
              <div
                onDoubleClick={() => player.playTracks(tracks, i)}
                className={clsx(
                  'group grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 rounded-lg px-3 py-2 transition hover:bg-white/5 md:grid-cols-[2.5rem_1fr_1fr_auto]',
                  isCurrent && 'bg-white/5',
                )}
              >
                <button
                  onClick={() => (isCurrent ? player.toggle() : player.playTracks(tracks, i))}
                  className="flex h-8 w-8 items-center justify-center justify-self-center rounded text-zinc-400"
                  aria-label={isCurrent && player.playing ? 'Pause' : `Lire ${t.title}`}
                >
                  <span className={clsx('tabular-nums group-hover:hidden', isCurrent && 'text-brand-400')}>
                    {isCurrent && player.playing ? <Equalizer /> : variant === 'album' ? (t.trackNumber ?? '–') : i + 1}
                  </span>
                  <span className="hidden text-white group-hover:block">
                    {isCurrent && player.playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                  </span>
                </button>

                <div className="flex min-w-0 items-center gap-3">
                  {variant === 'mixed' && <Cover albumId={t.albumId} hasCover={t.hasCover} className="h-10 w-10 shrink-0 rounded" />}
                  <div className="min-w-0">
                    <p className={clsx('truncate font-medium', isCurrent ? 'text-brand-400' : 'text-zinc-100')}>{t.title}</p>
                    <Link to={`/artists/${t.artistId}`} className="block truncate text-xs text-zinc-400 hover:underline">{t.artistName}</Link>
                  </div>
                </div>

                <div className="hidden min-w-0 md:block">
                  {variant === 'mixed' && (
                    <Link to={`/albums/${t.albumId}`} className="block truncate text-zinc-400 hover:underline">{t.albumTitle}</Link>
                  )}
                </div>

                <div className="flex w-28 items-center justify-end gap-1">
                  <button
                    onClick={() => toggleFavorite(t)}
                    aria-label={t.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                    className={clsx('rounded p-1 transition', t.favorite ? 'text-brand-400' : 'text-zinc-500 opacity-0 hover:text-white group-hover:opacity-100')}
                  >
                    <Heart size={16} fill={t.favorite ? 'currentColor' : 'none'} />
                  </button>
                  <span className="w-11 text-right tabular-nums text-zinc-400">{formatTime(t.duration)}</span>
                  <div className="relative">
                    <button onClick={() => setMenu(menu === i ? null : i)} aria-label="Plus d’actions"
                      className="rounded p-1 text-zinc-400 opacity-0 hover:text-white group-hover:opacity-100 focus:opacity-100">
                      <MoreHorizontal size={18} />
                    </button>
                    {menu === i && (
                      <Menu onClose={() => setMenu(null)}>
                        <MenuItem icon={ListStart} label="Lire ensuite" onClick={() => { player.playNext([t]); notify('Lu juste après le morceau en cours'); }} />
                        <MenuItem icon={ListEnd} label="Ajouter à la file d’attente" onClick={() => { player.addToQueue([t]); notify('Ajouté à la file d’attente'); }} />
                        <MenuItem icon={ListPlus} label="Ajouter à une playlist…" onClick={() => setAddTo([t])} />
                        {onRemove && <MenuItem icon={Trash2} label="Retirer de la playlist" onClick={() => onRemove(i)} danger />}
                      </Menu>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {addTo && <AddToPlaylistModal tracks={addTo} onClose={() => setAddTo(null)} />}
    </div>
  );
}

function Menu({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div ref={ref} onClick={onClose} className="absolute right-0 top-8 z-30 w-60 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 py-1 shadow-2xl">
      {children}
    </div>
  );
}

function MenuItem({ icon: Icon, label, onClick, danger }: { icon: typeof Play; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={clsx('flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-zinc-800', danger ? 'text-red-400' : 'text-zinc-200')}>
      <Icon size={16} /> {label}
    </button>
  );
}

/** Petite animation « en cours de lecture ». */
export function Equalizer() {
  return (
    <span className="flex h-4 items-end gap-[2px]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="w-[3px] animate-pulse rounded-sm bg-brand-400" style={{ height: `${[60, 100, 40][i]}%`, animationDelay: `${i * 150}ms` }} />
      ))}
    </span>
  );
}
