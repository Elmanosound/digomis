import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Heart, ListMusic, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX, X,
} from 'lucide-react';
import clsx from 'clsx';
import { api } from '../lib/api';
import { usePlayer } from '../lib/player';
import { formatTime } from '../lib/format';
import { Cover } from './Cover';
import { Equalizer } from './TrackList';

/** Lecteur permanent en bas de l'écran. */
export function PlayerBar() {
  const p = usePlayer();
  const [queueOpen, setQueueOpen] = useState(false);
  const t = p.current;
  const VolumeIcon = p.muted || p.volume === 0 ? VolumeX : p.volume < 0.5 ? Volume1 : Volume2;

  async function toggleFavorite() {
    if (!t) return;
    await api('PUT', `/me/favorites/${t.id}`, { favorite: !t.favorite });
    p.patchTrack(t.id, { favorite: !t.favorite });
  }

  return (
    <>
      <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800/80 bg-zinc-950/95 backdrop-blur">
        {p.error && <p className="bg-red-500/15 px-4 py-1 text-center text-xs text-red-300">{p.error}</p>}
        <div className="grid h-20 grid-cols-[1fr_auto] items-center gap-4 px-4 md:grid-cols-[1fr_2fr_1fr]">
          {/* Morceau en cours */}
          <div className="flex min-w-0 items-center gap-3">
            {t ? (
              <>
                <Link to={`/albums/${t.albumId}`} className="shrink-0">
                  <Cover albumId={t.albumId} hasCover={t.hasCover} className="h-14 w-14 rounded-md" />
                </Link>
                <div className="min-w-0">
                  <Link to={`/albums/${t.albumId}`} className="block truncate text-sm font-semibold hover:underline">{t.title}</Link>
                  <Link to={`/artists/${t.artistId}`} className="block truncate text-xs text-zinc-400 hover:underline">{t.artistName}</Link>
                </div>
                <button onClick={toggleFavorite} className={clsx('shrink-0 p-1', t.favorite ? 'text-brand-400' : 'text-zinc-500 hover:text-white')}
                  aria-label={t.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
                  <Heart size={18} fill={t.favorite ? 'currentColor' : 'none'} />
                </button>
              </>
            ) : (
              <p className="text-sm text-zinc-500">Choisissez un album ou un titre à écouter.</p>
            )}
          </div>

          {/* Commandes */}
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-2 sm:gap-4">
              <IconButton label="Aléatoire" active={p.shuffle} onClick={p.toggleShuffle} className="hidden sm:flex"><Shuffle size={18} /></IconButton>
              <IconButton label="Précédent" onClick={p.previous}><SkipBack size={20} fill="currentColor" /></IconButton>
              <button onClick={p.toggle} disabled={!t} aria-label={p.playing ? 'Pause' : 'Lecture'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-zinc-950 transition hover:scale-105 disabled:opacity-40">
                {p.playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
              </button>
              <IconButton label="Suivant" onClick={p.next}><SkipForward size={20} fill="currentColor" /></IconButton>
              <IconButton label={p.repeat === 'one' ? 'Répéter le titre' : p.repeat === 'all' ? 'Répéter la file' : 'Répétition désactivée'}
                active={p.repeat !== 'off'} onClick={p.cycleRepeat} className="hidden sm:flex">
                {p.repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
              </IconButton>
            </div>
            <div className="hidden w-full max-w-xl items-center gap-2 text-[11px] tabular-nums text-zinc-400 md:flex">
              <span className="w-10 text-right">{formatTime(p.position)}</span>
              <Slider value={p.position} max={p.duration || t?.duration || 0} onChange={p.seek} label="Position" />
              <span className="w-10">{formatTime(p.duration || t?.duration)}</span>
            </div>
          </div>

          {/* Volume + file d'attente */}
          <div className="hidden items-center justify-end gap-2 md:flex">
            <IconButton label="File d’attente" active={queueOpen} onClick={() => setQueueOpen((o) => !o)}><ListMusic size={18} /></IconButton>
            <IconButton label={p.muted ? 'Activer le son' : 'Couper le son'} onClick={p.toggleMute}><VolumeIcon size={18} /></IconButton>
            <div className="w-28"><Slider value={p.muted ? 0 : p.volume} max={1} onChange={p.setVolume} label="Volume" /></div>
          </div>
        </div>
        {/* Barre de progression fine sur mobile */}
        <div className="h-0.5 bg-zinc-800 md:hidden">
          <div className="h-full bg-brand-500" style={{ width: `${p.duration ? (p.position / p.duration) * 100 : 0}%` }} />
        </div>
      </footer>
      {queueOpen && <QueuePanel onClose={() => setQueueOpen(false)} />}
    </>
  );
}

function IconButton({ children, label, onClick, active, className }: {
  children: React.ReactNode; label: string; onClick: () => void; active?: boolean; className?: string;
}) {
  return (
    <button onClick={onClick} aria-label={label} title={label}
      className={clsx('relative flex h-8 w-8 items-center justify-center rounded-full transition hover:text-white', active ? 'text-brand-400' : 'text-zinc-400', className)}>
      {children}
      {active && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-brand-400" />}
    </button>
  );
}

function Slider({ value, max, onChange, label }: { value: number; max: number; onChange: (v: number) => void; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <input
      type="range"
      aria-label={label}
      min={0}
      max={max || 1}
      step={max > 2 ? 1 : 0.01}
      value={Math.min(value, max || 1)}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-1 w-full cursor-pointer appearance-none rounded-full bg-zinc-700 accent-brand-500 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
      style={{ background: `linear-gradient(to right, var(--color-brand-500) ${pct}%, #3f3f46 ${pct}%)` }}
    />
  );
}

function QueuePanel({ onClose }: { onClose: () => void }) {
  const p = usePlayer();
  const upcoming = p.queue.map((t, i) => ({ t, i })).filter(({ i }) => i > p.index);
  return (
    <aside className="fixed bottom-20 right-0 top-0 z-30 flex w-full max-w-sm flex-col border-l border-zinc-800 bg-zinc-950 shadow-2xl">
      <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
        <h2 className="font-semibold">File d’attente</h2>
        <div className="flex gap-1">
          {p.queue.length > 0 && <button className="btn-ghost px-2 py-1 text-xs" onClick={p.clearQueue}>Vider</button>}
          <button className="btn-ghost p-1.5" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {p.current && (
          <>
            <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">En cours</p>
            <QueueRow track={p.current} playing={p.playing} />
          </>
        )}
        <p className="px-2 pb-2 pt-5 text-xs font-semibold uppercase tracking-wider text-zinc-500">À suivre ({upcoming.length})</p>
        {upcoming.length === 0 && <p className="px-2 text-sm text-zinc-500">Rien d’autre dans la file.</p>}
        {upcoming.map(({ t, i }) => (
          <QueueRow key={`${t.id}-${i}`} track={t} onPlay={() => p.jumpTo(i)} onRemove={() => p.removeFromQueue(i)} />
        ))}
      </div>
    </aside>
  );
}

function QueueRow({ track, playing, onPlay, onRemove }: {
  track: NonNullable<ReturnType<typeof usePlayer>['current']>; playing?: boolean; onPlay?: () => void; onRemove?: () => void;
}) {
  return (
    <div className="group flex items-center gap-3 rounded-lg p-2 hover:bg-white/5">
      <button onClick={onPlay} className="relative shrink-0" disabled={!onPlay} aria-label={`Lire ${track.title}`}>
        <Cover albumId={track.albumId} hasCover={track.hasCover} className="h-10 w-10 rounded" />
        {playing && <span className="absolute inset-0 flex items-center justify-center bg-black/50"><Equalizer /></span>}
      </button>
      <div className="min-w-0 flex-1">
        <p className={clsx('truncate text-sm font-medium', playing && 'text-brand-400')}>{track.title}</p>
        <p className="truncate text-xs text-zinc-400">{track.artistName}</p>
      </div>
      {onRemove && (
        <button onClick={onRemove} className="p-1 text-zinc-500 opacity-0 hover:text-white group-hover:opacity-100" aria-label="Retirer de la file">
          <X size={16} />
        </button>
      )}
    </div>
  );
}
