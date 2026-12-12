import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Heart, ListMusic, ListPlus, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import clsx from 'clsx';
import { usePlayer } from '../lib/player';
import { formatTime } from '../lib/format';
import { AddToPlaylistModal } from './AddToPlaylistModal';
import { Cover } from './Cover';
import { Slider } from './PlayerBar';

/** Lecteur plein écran, sur téléphone. */
export function NowPlaying({ onClose, onFavorite, onQueue }: { onClose: () => void; onFavorite: () => void; onQueue: () => void }) {
  const p = usePlayer();
  const [adding, setAdding] = useState(false);
  const t = p.current;
  if (!t) return null;
  const side = 'flex h-12 w-12 items-center justify-center rounded-full';

  return (
    <div role="dialog" aria-label="Lecteur" className="fixed inset-0 z-40 flex flex-col bg-gradient-to-b from-zinc-800 to-zinc-950 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] md:hidden">
      <header className="flex shrink-0 items-center justify-between px-3 py-2">
        <button onClick={onClose} className={side} aria-label="Réduire le lecteur"><ChevronDown size={28} /></button>
        <Link to={`/albums/${t.albumId}`} replace className="min-w-0 truncate text-sm font-medium text-zinc-300">{t.albumTitle}</Link>
        <button onClick={onQueue} className={side} aria-label="File d’attente"><ListMusic size={22} /></button>
      </header>

      <div className="flex min-h-0 flex-1 items-center justify-center px-7 py-4">
        <Cover albumId={t.albumId} hasCover={t.hasCover} className="aspect-square max-h-full w-full max-w-96 rounded-2xl shadow-2xl" />
      </div>

      <div className="shrink-0 px-7">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xl font-bold">{t.title}</p>
            <Link to={`/artists/${t.artistId}`} replace className="block truncate text-zinc-400">{t.artistName}</Link>
          </div>
          <button onClick={() => setAdding(true)} className={side} aria-label="Ajouter à une playlist"><ListPlus size={24} /></button>
          <button onClick={onFavorite} className={clsx(side, '-mr-3', t.favorite && 'text-brand-400')} aria-label={t.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
            <Heart size={24} fill={t.favorite ? 'currentColor' : 'none'} />
          </button>
        </div>

        <div className="mt-2">
          <Slider value={p.position} max={p.duration || t.duration || 0} onChange={p.seek} label="Position" />
          <div className="-mt-2 flex justify-between text-xs tabular-nums text-zinc-400">
            <span>{formatTime(p.position)}</span><span>{formatTime(p.duration || t.duration)}</span>
          </div>
        </div>
        {p.error && <p className="mt-2 text-center text-xs text-red-300">{p.error}</p>}

        <div className="-mx-3 flex items-center justify-between py-4">
          <button onClick={p.toggleShuffle} aria-pressed={p.shuffle} className={clsx(side, p.shuffle ? 'text-brand-400' : 'text-zinc-400')} aria-label="Aléatoire"><Shuffle size={22} /></button>
          <button onClick={p.previous} className={side} aria-label="Précédent"><SkipBack size={30} fill="currentColor" /></button>
          <button onClick={p.toggle} aria-label={p.playing ? 'Pause' : 'Lecture'} className="flex h-17 w-17 items-center justify-center rounded-full bg-white text-zinc-950 transition active:scale-95">
            {p.playing ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
          </button>
          <button onClick={p.next} className={side} aria-label="Suivant"><SkipForward size={30} fill="currentColor" /></button>
          <button onClick={p.cycleRepeat} className={clsx(side, p.repeat !== 'off' ? 'text-brand-400' : 'text-zinc-400')}
            aria-label={p.repeat === 'one' ? 'Répéter le titre' : p.repeat === 'all' ? 'Répéter la file' : 'Répétition désactivée'}>
            {p.repeat === 'one' ? <Repeat1 size={22} /> : <Repeat size={22} />}
          </button>
        </div>
      </div>
      {adding && <AddToPlaylistModal tracks={[t]} onClose={() => setAdding(false)} />}
    </div>
  );
}
