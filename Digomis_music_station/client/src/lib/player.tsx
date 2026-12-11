// Lecteur audio global : un seul <audio> pour toute l'appli, une file
// d'attente, l'aléatoire, la répétition, et l'intégration aux contrôles
// multimédia du système (touches du clavier, notifications Zorin/GNOME).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Track } from '@digomis-music/shared';
import { api, coverUrl } from './api';
import { shuffled } from './format';

export type RepeatMode = 'off' | 'all' | 'one';

interface PlayerState {
  queue: Track[];
  index: number;
  playing: boolean;
  position: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  error: string | null;
}

interface PlayerApi extends PlayerState {
  current: Track | null;
  /** Remplace la file et lance la lecture. */
  playTracks: (tracks: Track[], startIndex?: number, opts?: { shuffle?: boolean }) => void;
  playNext: (tracks: Track[]) => void;
  addToQueue: (tracks: Track[]) => void;
  jumpTo: (index: number) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  toggle: () => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  /** Met à jour un morceau partout dans la file (ex. favori). */
  patchTrack: (id: string, patch: Partial<Track>) => void;
}

const PlayerContext = createContext<PlayerApi | null>(null);
const STORAGE_KEY = 'digomis-music-player';

function loadSaved(): Partial<PlayerState> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

// Jeton d'écoute partagé (12 h), renouvelé avant expiration.
let streamToken: { value: string; expires: number } | null = null;
async function getStreamToken(force = false): Promise<string> {
  if (!force && streamToken && streamToken.expires - Date.now() > 10 * 60_000) return streamToken.value;
  const r = await api<{ token: string; expiresIn: number }>('POST', '/stream-token');
  streamToken = { value: r.token, expires: Date.now() + r.expiresIn * 1000 };
  return r.token;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const saved = useMemo(loadSaved, []);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<PlayerState>({
    queue: saved.queue ?? [],
    index: saved.index ?? 0,
    playing: false,
    position: 0,
    duration: 0,
    volume: saved.volume ?? 0.9,
    muted: false,
    shuffle: saved.shuffle ?? false,
    repeat: saved.repeat ?? 'off',
    error: null,
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  // Ordre de lecture d'origine, pour revenir de l'aléatoire.
  const originalQueue = useRef<Track[] | null>(null);
  const loadedId = useRef<string | null>(null);
  const autoplay = useRef(false);
  const scrobbled = useRef(false);
  // Incrémenté pour forcer le rechargement du morceau courant.
  const [reload, setReload] = useState(0);

  const current = state.queue[state.index] ?? null;

  // Persistance de la file (sans la position).
  useEffect(() => {
    const { queue, index, volume, shuffle, repeat } = state;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ queue: queue.slice(0, 500), index, volume, shuffle, repeat }));
  }, [state.queue, state.index, state.volume, state.shuffle, state.repeat]); // eslint-disable-line react-hooks/exhaustive-deps

  // Charge le morceau courant dans <audio>.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!current) {
      audio.removeAttribute('src');
      audio.load();
      loadedId.current = null;
      return;
    }
    if (loadedId.current === current.id) return;
    loadedId.current = current.id;
    scrobbled.current = false;
    let cancelled = false;
    getStreamToken()
      .then((token) => {
        if (cancelled) return;
        audio.src = `/api/v1/stream/${current.id}?t=${encodeURIComponent(token)}`;
        setState((s) => ({ ...s, position: 0, duration: current.duration, error: null }));
        if (autoplay.current) audio.play().catch(() => {});
      })
      .catch((e) => setState((s) => ({ ...s, error: e.message })));
    return () => {
      cancelled = true;
    };
  }, [current, reload]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = state.volume;
  }, [state.volume]);
  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = state.muted;
  }, [state.muted]);

  const go = useCallback((index: number, play = true) => {
    autoplay.current = play;
    // Même morceau (ex. file d'un seul titre en répétition) : on le relance.
    if (index === stateRef.current.index && audioRef.current) {
      audioRef.current.currentTime = 0;
      if (play) audioRef.current.play().catch(() => {});
      scrobbled.current = false;
      return;
    }
    loadedId.current = null;
    setReload((n) => n + 1);
    setState((s) => ({ ...s, index, position: 0 }));
  }, []);

  const next = useCallback(() => {
    const { index, queue, repeat } = stateRef.current;
    if (index + 1 < queue.length) go(index + 1);
    else if (repeat === 'all' && queue.length) go(0);
    else {
      audioRef.current?.pause();
      audioRef.current && (audioRef.current.currentTime = 0);
    }
  }, [go]);

  const previous = useCallback(() => {
    const audio = audioRef.current;
    // Après 3 s de lecture, « précédent » revient au début du morceau.
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const { index, queue, repeat } = stateRef.current;
    if (index > 0) go(index - 1);
    else if (repeat === 'all' && queue.length) go(queue.length - 1);
    else if (audio) audio.currentTime = 0;
  }, [go]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !stateRef.current.queue.length) return;
    if (audio.paused) {
      autoplay.current = true;
      audio.play().catch(() => {});
    } else audio.pause();
  }, []);

  const seek = useCallback((seconds: number) => {
    if (audioRef.current) audioRef.current.currentTime = seconds;
    setState((s) => ({ ...s, position: seconds }));
  }, []);

  const playTracks = useCallback<PlayerApi['playTracks']>((tracks, startIndex = 0, opts) => {
    if (!tracks.length) return;
    const shuffle = opts?.shuffle ?? stateRef.current.shuffle;
    let queue = tracks;
    let index = startIndex;
    originalQueue.current = shuffle ? tracks : null;
    if (shuffle) {
      // Bouton « Aléatoire » : tout est mélangé. Mode aléatoire actif et clic
      // sur un morceau précis : ce morceau d'abord, le reste mélangé.
      queue = opts?.shuffle
        ? shuffled(tracks)
        : [tracks[startIndex], ...shuffled(tracks.filter((_, i) => i !== startIndex))];
      index = 0;
    }
    autoplay.current = true;
    loadedId.current = null;
    setReload((n) => n + 1);
    setState((s) => ({ ...s, queue, index, shuffle, position: 0 }));
  }, []);

  const playNext = useCallback((tracks: Track[]) => {
    setState((s) => {
      if (!s.queue.length) return { ...s, queue: tracks, index: 0 };
      const queue = [...s.queue];
      queue.splice(s.index + 1, 0, ...tracks);
      return { ...s, queue };
    });
  }, []);

  const addToQueue = useCallback((tracks: Track[]) => {
    setState((s) => ({ ...s, queue: [...s.queue, ...tracks] }));
  }, []);

  const removeFromQueue = useCallback((i: number) => {
    setState((s) => {
      const queue = s.queue.filter((_, k) => k !== i);
      let index = s.index;
      if (i < s.index) index--;
      else if (i === s.index) {
        loadedId.current = null;
        autoplay.current = s.playing;
        setReload((n) => n + 1);
        index = Math.min(index, queue.length - 1);
      }
      return { ...s, queue, index: Math.max(0, index) };
    });
  }, []);

  const clearQueue = useCallback(() => {
    audioRef.current?.pause();
    originalQueue.current = null;
    setState((s) => ({ ...s, queue: [], index: 0, playing: false, position: 0 }));
  }, []);

  const toggleShuffle = useCallback(() => {
    setState((s) => {
      const cur = s.queue[s.index];
      if (!s.shuffle) {
        originalQueue.current = s.queue;
        const rest = shuffled(s.queue.filter((_, i) => i !== s.index));
        return { ...s, shuffle: true, queue: cur ? [cur, ...rest] : rest, index: 0 };
      }
      const orig = originalQueue.current ?? s.queue;
      originalQueue.current = null;
      const idx = cur ? orig.findIndex((t) => t.id === cur.id) : 0;
      return { ...s, shuffle: false, queue: orig, index: Math.max(0, idx) };
    });
  }, []);

  const cycleRepeat = useCallback(() => {
    setState((s) => ({ ...s, repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off' }));
  }, []);

  const patchTrack = useCallback((id: string, patch: Partial<Track>) => {
    setState((s) => ({ ...s, queue: s.queue.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  }, []);

  // ── Contrôles multimédia du système (Media Session API) ──
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    if (!current) {
      navigator.mediaSession.metadata = null;
      return;
    }
    const art = coverUrl(current.albumId, current.hasCover);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artistName,
      album: current.albumTitle,
      artwork: art ? [{ src: new URL(art, location.origin).href, sizes: '512x512' }] : [],
    });
    document.title = `${current.title} · ${current.artistName}`;
    return () => {
      document.title = 'Digomis Music Station';
    };
  }, [current]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', toggle);
    ms.setActionHandler('pause', toggle);
    ms.setActionHandler('nexttrack', next);
    ms.setActionHandler('previoustrack', previous);
    ms.setActionHandler('seekto', (d) => d.seekTime !== undefined && seek(d.seekTime));
  }, [toggle, next, previous, seek]);

  // Raccourci clavier : espace = lecture/pause (hors champs de saisie).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.code !== 'Space' || /INPUT|TEXTAREA|SELECT|BUTTON/.test(t.tagName) || t.isContentEditable) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);

  const value: PlayerApi = {
    ...state,
    current,
    playTracks,
    playNext,
    addToQueue,
    jumpTo: (i) => go(i),
    removeFromQueue,
    clearQueue,
    toggle,
    next,
    previous,
    seek,
    setVolume: (v) => setState((s) => ({ ...s, volume: Math.min(1, Math.max(0, v)), muted: false })),
    toggleMute: () => setState((s) => ({ ...s, muted: !s.muted })),
    toggleShuffle,
    cycleRepeat,
    patchTrack,
  };

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="auto"
        onPlay={() => setState((s) => ({ ...s, playing: true }))}
        onPause={() => setState((s) => ({ ...s, playing: false }))}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setState((s) => ({ ...s, duration: d }));
        }}
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          setState((s) => (Math.abs(s.position - a.currentTime) >= 0.25 ? { ...s, position: a.currentTime } : s));
          // Historique : morceau compté après 30 s ou la moitié de sa durée.
          const cur = stateRef.current.queue[stateRef.current.index];
          if (cur && !scrobbled.current && (a.currentTime >= 30 || (a.duration > 0 && a.currentTime >= a.duration / 2))) {
            scrobbled.current = true;
            api('POST', '/me/history', { trackId: cur.id }).catch(() => {});
          }
        }}
        onEnded={() => {
          if (stateRef.current.repeat === 'one' && audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
            scrobbled.current = false;
          } else next();
        }}
        onError={async () => {
          const audio = audioRef.current;
          if (!audio?.src || !current) return;
          // Jeton expiré ? On en redemande un et on réessaie une fois.
          if (!audio.dataset.retried) {
            audio.dataset.retried = '1';
            try {
              const token = await getStreamToken(true);
              audio.src = `/api/v1/stream/${current.id}?t=${encodeURIComponent(token)}`;
              audio.play().catch(() => {});
              return;
            } catch {
              /* on affiche l'erreur ci-dessous */
            }
          }
          delete audio.dataset.retried;
          setState((s) => ({ ...s, playing: false, error: `Lecture impossible : ${current.title} (${current.format})` }));
        }}
        onPlaying={(e) => {
          delete e.currentTarget.dataset.retried;
        }}
      />
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer doit être utilisé dans <PlayerProvider>');
  return ctx;
}
