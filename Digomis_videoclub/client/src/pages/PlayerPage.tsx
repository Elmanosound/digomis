// Lecteur vidéo. Le serveur choisit le mode selon ce que le navigateur sait lire :
//  - direct : le fichier tel quel, avance rapide native ;
//  - remux / transcode : flux converti par ffmpeg, qui ne se « rembobine » pas.
//    Un saut relance alors le flux à partir du point voulu (&start=), et le
//    lecteur affiche le temps réel = début du flux + position dans le flux.
// D'où des commandes maison plutôt que celles du navigateur.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, AudioLines, Captions, Check, Info, Maximize, Minimize, Pause, Play,
  RotateCcw, RotateCw, SkipForward, Volume2, VolumeX,
} from 'lucide-react';
import type { MediaKind, PlaybackInfo, PlaybackRequest } from '@digomis-videoclub/shared';
import { api } from '../lib/api';
import { clientCaps } from '../lib/caps';
import { isTouch } from '../lib/touch';
import { Spinner } from '../components/Spinner';

const SAVE_EVERY_S = 10;
const SEEK_DEBOUNCE_MS = 350;
const DOUBLE_TAP_MS = 300;

function fmtTime(s: number): string {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

type Menu = null | 'subs' | 'audio' | 'info';

export function PlayerPage() {
  const { kind, id } = useParams<{ kind: MediaKind; id: string }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const [info, setInfo] = useState<PlaybackInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [src, setSrc] = useState('');
  // Début du flux en cours dans le film (0 en lecture directe).
  const [offset, setOffset] = useState(0);
  const [time, setTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [paused, setPaused] = useState(true);
  const [waiting, setWaiting] = useState(true);
  const [scrub, setScrub] = useState<number | null>(null);
  const [volume, setVolume] = useState(() => Number(localStorage.getItem('vc-volume') ?? 1));
  const [muted, setMuted] = useState(false);
  const [subId, setSubId] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showNext, setShowNext] = useState(false);
  // Au doigt : commandes au centre, toucher pour les afficher, double toucher pour sauter de 10 s.
  const [touch] = useState(isTouch);
  const [jump, setJump] = useState<-1 | 1 | null>(null);
  const lastTap = useRef(0);
  const jumpTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const lastSaved = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const seekTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Position à appliquer quand la lecture directe a chargé le fichier.
  const pendingDirectSeek = useRef<number | null>(null);
  // Pendant un saut en flux converti, l'ancien flux continue d'envoyer des temps : on les ignore.
  const seeking = useRef(false);
  const triedFallback = useRef(false);
  const request = useRef<PlaybackRequest>({});
  const timeRef = useRef(0);
  timeRef.current = time;
  const menuRef = useRef<Menu>(null);
  menuRef.current = menu;

  const duration = info?.duration ?? videoDuration;
  const direct = info?.mode === 'direct';

  // ── Démarrer un flux à une position donnée ─────────────────
  const startAt = useCallback(async (pi: PlaybackInfo, at: number) => {
    setVideoError(null);
    setWaiting(true);
    setTime(at);
    if (pi.mode === 'direct') {
      seeking.current = false;
      setOffset(0);
      pendingDirectSeek.current = at > 0 ? at : null;
      setSrc(pi.streamUrl);
      return;
    }
    seeking.current = true;
    let start = at;
    if (pi.seekUrl && at > 0) {
      // Remux : l'image est recopiée, le flux ne peut démarrer que sur une image clé.
      try {
        const r = await fetch(`${pi.seekUrl}&at=${at.toFixed(3)}`);
        if (r.ok) start = ((await r.json()) as { start: number }).start;
      } catch {
        /* on garde la position demandée */
      }
    }
    setOffset(start);
    setTime(start);
    setSrc(`${pi.streamUrl}&start=${start.toFixed(3)}`);
  }, []);

  /** (Re)demande au serveur comment lire, puis démarre à `at`. */
  const load = useCallback(
    async (req: PlaybackRequest, at: number) => {
      request.current = req;
      try {
        const pi = await api<PlaybackInfo>('POST', `/playback/${kind}/${id}`, { caps: clientCaps(), ...req });
        setInfo(pi);
        await startAt(pi, at);
        return pi;
      } catch (e) {
        setError((e as Error).message);
        return null;
      }
    },
    [kind, id, startAt],
  );

  // Premier chargement.
  useEffect(() => {
    setInfo(null);
    setSrc('');
    setShowNext(false);
    setSubId(null);
    triedFallback.current = false;
    const restart = params.get('restart') === '1';
    (async () => {
      try {
        const pi = await api<PlaybackInfo>('POST', `/playback/${kind}/${id}`, { caps: clientCaps() });
        request.current = {};
        setInfo(pi);
        const firstText = pi.subtitles.find((s) => s.type === 'text');
        if (firstText && firstText.lang === 'fr' && pi.subtitles[0]?.id === firstText.id) setSubId(firstText.id);
        const d = pi.duration ?? Infinity;
        const resume = !restart && pi.startPosition > 15 && pi.startPosition < d - 30 ? pi.startPosition : 0;
        await startAt(pi, resume);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id]);

  // ── Progression ────────────────────────────────────────────
  const save = useCallback(
    (opts: { keepalive?: boolean } = {}) => {
      if (!info || !duration || seeking.current) return;
      const position = timeRef.current;
      lastSaved.current = position;
      api('PUT', '/progress', { kind: info.kind, id: info.id, position, duration }, opts).catch(() => {});
    },
    [info, duration],
  );

  useEffect(() => {
    const onHide = () => save({ keepalive: true });
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      save({ keepalive: true });
    };
  }, [save]);

  // ── Saut dans le film ──────────────────────────────────────
  const seekTo = useCallback(
    (t: number) => {
      if (!info) return;
      const target = Math.max(0, Math.min(t, (duration || Infinity) - 1));
      const v = videoRef.current;
      if (info.mode === 'direct') {
        if (v) v.currentTime = target;
        setTime(target);
        return;
      }
      // Flux converti : on regroupe les appuis rapides (← ← ←) en un seul redémarrage.
      seeking.current = true;
      setTime(target);
      clearTimeout(seekTimer.current);
      seekTimer.current = setTimeout(() => startAt(info, target), SEEK_DEBOUNCE_MS);
    },
    [info, duration, startAt],
  );
  useEffect(() => () => clearTimeout(seekTimer.current), []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  const toggleFullscreen = useCallback(() => {
    const root = rootRef.current;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (root?.requestFullscreen) {
      // Téléphone Android : l'image passe en paysage avec le plein écran (refusé ailleurs, sans gravité).
      const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      root.requestFullscreen().then(() => (isTouch() ? orientation.lock?.('landscape') : undefined)).catch(() => {});
    } else {
      // iPhone : seul le lecteur du système sait passer en plein écran.
      (videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.();
    }
  }, []);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Volume mémorisé d'une vidéo à l'autre.
  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      v.volume = volume;
      v.muted = muted;
    }
    localStorage.setItem('vc-volume', String(volume));
  }, [volume, muted, src]);

  // ── Barres masquées après 3 s sans bouger ──────────────────
  const poke = useCallback(() => {
    setChromeVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      // Les barres restent affichées tant qu'un menu est ouvert ou la vidéo en pause.
      if (!videoRef.current?.paused && !menuRef.current) setChromeVisible(false);
    }, 3000);
  }, []);
  useEffect(() => () => clearTimeout(hideTimer.current), []);
  useEffect(() => {
    if (!menu) poke();
  }, [menu, poke]);

  const onTap = (e: React.MouseEvent) => {
    if (menu) return setMenu(null);
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      const side = e.clientX < window.innerWidth / 2 ? -1 : 1;
      seekTo(timeRef.current + side * 10);
      setJump(side);
      clearTimeout(jumpTimer.current);
      jumpTimer.current = setTimeout(() => setJump(null), 600);
      lastTap.current = now;
      return;
    }
    lastTap.current = now;
    if (chromeVisible && !paused) {
      clearTimeout(hideTimer.current);
      setChromeVisible(false);
    } else poke();
  };
  useEffect(() => () => clearTimeout(jumpTimer.current), []);

  // ── Clavier ────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k === ' ' || k === 'k') togglePlay();
      else if (k === 'ArrowLeft') seekTo(timeRef.current - 10);
      else if (k === 'ArrowRight') seekTo(timeRef.current + 10);
      else if (k === 'ArrowUp') setVolume((x) => Math.min(1, x + 0.1));
      else if (k === 'ArrowDown') setVolume((x) => Math.max(0, x - 0.1));
      else if (k === 'f') toggleFullscreen();
      else if (k === 'm') setMuted((x) => !x);
      else if (k === 'Escape' && menu) setMenu(null);
      else return;
      e.preventDefault();
      poke();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, seekTo, toggleFullscreen, poke, menu]);

  // ── Sous-titres : une seule balise <track>, affichée d'office ──
  const sub = info?.subtitles.find((s) => s.id === subId && s.type === 'text') ?? null;
  const trackSrc = sub?.url ? `${sub.url}${offset > 0 ? `&offset=${offset.toFixed(3)}` : ''}` : null;
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const apply = () => {
      for (let i = 0; i < v.textTracks.length; i++) v.textTracks[i].mode = trackSrc ? 'showing' : 'disabled';
    };
    apply();
    v.textTracks.addEventListener('addtrack', apply);
    return () => v.textTracks.removeEventListener('addtrack', apply);
  }, [trackSrc]);

  // Sous-titres remontés au-dessus de la barre de commandes quand elle est affichée.
  // On ne touche qu'aux répliques à l'écran, à chaque changement (cuechange).
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !trackSrc) return;
    const line = chromeVisible ? -5 : 'auto';
    let track: TextTrack | null = null;
    const lift = () => {
      const cues = track?.activeCues;
      if (cues) for (let i = 0; i < cues.length; i++) (cues[i] as VTTCue).line = line;
    };
    const attach = () => {
      if (track || !v.textTracks.length) return;
      track = v.textTracks[0];
      track.addEventListener('cuechange', lift);
      lift();
    };
    attach();
    v.textTracks.addEventListener('addtrack', attach);
    return () => {
      v.textTracks.removeEventListener('addtrack', attach);
      track?.removeEventListener('cuechange', lift);
    };
  }, [chromeVisible, trackSrc]);

  const chooseSubtitle = (sid: string | null) => {
    setMenu(null);
    if (!info) return;
    const s = info.subtitles.find((x) => x.id === sid);
    if (s?.type === 'image') {
      // Sous-titre image (Blu-ray, DVD) : il faut l'incruster, donc reconvertir l'image.
      setSubId(sid);
      load({ ...request.current, burn: Number(s.id.slice(1)) }, timeRef.current);
      return;
    }
    setSubId(sid);
    if (info.burn != null) load({ ...request.current, burn: null }, timeRef.current);
  };

  const chooseAudio = (index: number) => {
    setMenu(null);
    if (!info || index === info.audio) return;
    load({ ...request.current, audio: index }, timeRef.current);
  };

  // ── Rendu ──────────────────────────────────────────────────
  if (error) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-black text-center">
        <p>{error}</p>
        <button className="btn-secondary" onClick={() => navigate(-1)}>Retour</button>
      </div>
    );
  }
  if (!info) return <div className="bg-black"><Spinner fullscreen /></div>;

  const goNext = () => info.next && navigate(`/watch/${info.next.kind}/${info.next.id}`, { replace: true });
  const shown = scrub ?? time;
  const pct = duration ? (shown / duration) * 100 : 0;
  const bufPct = duration ? Math.min(100, (buffered / duration) * 100) : 0;
  const burning = info.burn != null;

  return (
    <div
      ref={rootRef}
      className={`fixed inset-0 select-none bg-black ${chromeVisible ? '' : 'cursor-none'}`}
      onMouseMove={touch ? undefined : poke}
    >
      <video
        key={info.id}
        ref={videoRef}
        src={src || undefined}
        className="h-full w-full"
        autoPlay
        playsInline
        onClick={(e) => (touch ? onTap(e) : menu ? setMenu(null) : togglePlay())}
        onDoubleClick={touch ? undefined : toggleFullscreen}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (Number.isFinite(v.duration)) setVideoDuration(v.duration);
          const at = pendingDirectSeek.current;
          pendingDirectSeek.current = null;
          // Reprise, sauf si l'on était à moins de 30 s de la fin.
          if (at != null && (!Number.isFinite(v.duration) || at < v.duration - 30)) v.currentTime = at;
        }}
        onLoadedData={() => {
          seeking.current = false;
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (seeking.current) return;
          const t = offset + v.currentTime;
          setTime(t);
          if (v.buffered.length) setBuffered(offset + v.buffered.end(v.buffered.length - 1));
          if (Math.abs(t - lastSaved.current) >= SAVE_EVERY_S) save();
          if (info.next && duration) setShowNext(duration - t < 40);
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => {
          setWaiting(false);
          seeking.current = false;
        }}
        onCanPlay={() => setWaiting(false)}
        onPause={() => {
          setPaused(true);
          save();
          setChromeVisible(true);
        }}
        onPlay={() => {
          setPaused(false);
          poke();
        }}
        onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
        onEnded={() => {
          save();
          if (info.next) goNext();
        }}
        onError={() => {
          if (!src) return;
          // La lecture directe a échoué (format mal annoncé par le navigateur) : on convertit.
          if (direct && info.transcodingAvailable && !triedFallback.current) {
            triedFallback.current = true;
            load({ ...request.current, force: 'transcode' }, timeRef.current);
            return;
          }
          setWaiting(false);
          setVideoError(direct && !info.transcodingAvailable ? 'nofmpeg' : 'failed');
        }}
      >
        {trackSrc && sub && <track key={trackSrc} kind="subtitles" src={trackSrc} srcLang={sub.lang} label={sub.label} default />}
      </video>

      {waiting && !videoError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-12 w-12 animate-spin rounded-full border-2 border-white/20 border-t-brand-500" />
        </div>
      )}

      {jump && (
        <div className={`pointer-events-none absolute inset-y-0 flex w-1/3 items-center justify-center bg-white/10 text-lg font-semibold ${jump < 0 ? 'left-0 rounded-r-full' : 'right-0 rounded-l-full'}`}>
          {jump < 0 ? '− 10 s' : '+ 10 s'}
        </div>
      )}

      {/* Commandes au centre, pour le pouce */}
      {touch && !videoError && (
        <div className={`pointer-events-none absolute inset-0 flex items-center justify-center gap-8 bg-black/30 transition-opacity duration-300 ${chromeVisible ? 'opacity-100' : 'opacity-0'}`}>
          <BigButton shown={chromeVisible} label="Reculer de 10 s" onClick={() => { seekTo(timeRef.current - 10); poke(); }}><RotateCcw size={26} /></BigButton>
          <BigButton shown={chromeVisible && !waiting} label={paused ? 'Lecture' : 'Pause'} onClick={togglePlay} big>
            {paused ? <Play size={34} className="ml-1 fill-current" /> : <Pause size={34} className="fill-current" />}
          </BigButton>
          <BigButton shown={chromeVisible} label="Avancer de 10 s" onClick={() => { seekTo(timeRef.current + 10); poke(); }}><RotateCw size={26} /></BigButton>
        </div>
      )}

      {/* Barre de titre */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 to-transparent pb-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))] transition-opacity duration-300 sm:pb-6 sm:pt-6 ${chromeVisible ? 'opacity-100' : 'opacity-0'}`}
      >
        <div className={`flex items-center gap-4 ${chromeVisible || !touch ? 'pointer-events-auto' : ''}`}>
          <button onClick={() => navigate(info.backTo)} className="flex h-10 w-10 items-center justify-center rounded-full bg-black/40 hover:bg-white/20" aria-label="Retour">
            <ArrowLeft />
          </button>
          <div className="min-w-0">
            <p className="truncate font-semibold sm:text-lg">{info.title}</p>
            {info.subtitle && <p className="truncate text-sm text-zinc-300">{info.subtitle}</p>}
          </div>
        </div>
      </div>

      {/* Commandes */}
      <div
        onPointerDown={poke}
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-12 transition-opacity duration-300 ${chromeVisible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        {/* Barre de progression */}
        <div className="group relative flex h-5 items-center touch:h-8">
          <div className="pointer-events-none absolute inset-x-0 h-1 rounded-full bg-white/20 group-hover:h-1.5">
            <div className="absolute inset-y-0 left-0 rounded-full bg-white/30" style={{ width: `${bufPct}%` }} />
            <div className="absolute inset-y-0 left-0 rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
          </div>
          <input
            type="range"
            aria-label="Position"
            min={0}
            max={duration || 0}
            step={1}
            value={Math.min(shown, duration || 0)}
            disabled={!duration}
            onChange={(e) => setScrub(Number(e.target.value))}
            onPointerUp={() => {
              if (scrub != null) seekTo(scrub);
              setScrub(null);
            }}
            onKeyUp={() => {
              if (scrub != null) seekTo(scrub);
              setScrub(null);
            }}
            className="absolute inset-x-0 h-full w-full cursor-pointer touch-none opacity-0"
          />
          <div
            className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-white opacity-0 shadow group-hover:opacity-100 touch:h-4 touch:w-4 touch:opacity-100"
            style={{ left: `${pct}%` }}
          />
        </div>

        <div className="mt-1 flex items-center gap-1 sm:gap-2">
          {!touch && <>
          <CtrlButton label={paused ? 'Lecture' : 'Pause'} onClick={togglePlay}>
            {paused ? <Play className="fill-current" /> : <Pause className="fill-current" />}
          </CtrlButton>
          <CtrlButton label="Reculer de 10 s" onClick={() => seekTo(time - 10)}><RotateCcw size={20} /></CtrlButton>
          <CtrlButton label="Avancer de 10 s" onClick={() => seekTo(time + 10)}><RotateCw size={20} /></CtrlButton>
          <div className="group/vol flex items-center">
            <CtrlButton label={muted ? 'Activer le son' : 'Couper le son'} onClick={() => setMuted((m) => !m)}>
              {muted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </CtrlButton>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setVolume(Number(e.target.value));
                setMuted(false);
              }}
              className="hidden w-20 accent-white sm:block"
            />
          </div>
          </>}
          <span className="text-sm sm:ml-2 tabular-nums text-zinc-200">
            {fmtTime(shown)} <span className="text-zinc-500">/ {duration ? fmtTime(duration) : '–:––'}</span>
          </span>

          <div className="relative ml-auto flex items-center gap-1 sm:gap-2">
            {!direct && (
              <CtrlButton label="Infos de lecture" onClick={() => setMenu(menu === 'info' ? null : 'info')}>
                <Info size={20} />
              </CtrlButton>
            )}
            {info.subtitles.length > 0 && (
              <CtrlButton label="Sous-titres" active={Boolean(subId)} onClick={() => setMenu(menu === 'subs' ? null : 'subs')}>
                <Captions size={20} />
              </CtrlButton>
            )}
            {info.audioTracks.length > 1 && (
              <CtrlButton label="Langue audio" onClick={() => setMenu(menu === 'audio' ? null : 'audio')}>
                <AudioLines size={20} />
              </CtrlButton>
            )}
            <CtrlButton label={fullscreen ? 'Quitter le plein écran' : 'Plein écran'} onClick={toggleFullscreen}>
              {fullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
            </CtrlButton>

            {menu === 'subs' && (
              <Popover title="Sous-titres">
                <MenuItem selected={!subId} onClick={() => chooseSubtitle(null)}>Désactivés</MenuItem>
                {info.subtitles.map((s) => (
                  <MenuItem key={s.id} selected={subId === s.id} onClick={() => chooseSubtitle(s.id)}>
                    {s.label}
                    {s.type === 'image' && <span className="ml-1 text-xs text-zinc-500">· incrusté</span>}
                  </MenuItem>
                ))}
              </Popover>
            )}
            {menu === 'audio' && (
              <Popover title="Langue audio">
                {info.audioTracks.map((a) => (
                  <MenuItem key={a.index} selected={info.audio === a.index} onClick={() => chooseAudio(a.index)}>
                    {a.label}
                  </MenuItem>
                ))}
              </Popover>
            )}
            {menu === 'info' && (
              <Popover title={info.mode === 'remux' ? 'Conversion légère' : 'Conversion complète'}>
                <ul className="space-y-1 px-3 pb-2 text-sm text-zinc-300">
                  {info.reasons.map((r) => <li key={r}>• {r}</li>)}
                </ul>
                <p className="px-3 pb-1 text-xs text-zinc-500">
                  {info.mode === 'remux'
                    ? 'L’image est gardée telle quelle : peu de calcul pour le mini PC.'
                    : 'L’image est recalculée par le mini PC : un saut met quelques secondes à repartir.'}
                </p>
                {burning && <p className="px-3 pb-1 text-xs text-zinc-500">Sous-titres incrustés dans l’image.</p>}
              </Popover>
            )}
          </div>
        </div>
      </div>

      {showNext && info.next && (
        <button onClick={goNext} className="btn-light absolute bottom-28 right-[max(1.5rem,env(safe-area-inset-right))] shadow-2xl">
          <SkipForward size={18} /> Épisode suivant
        </button>
      )}

      {videoError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-6">
          <div className="max-w-md text-center">
            <AlertTriangle className="mx-auto text-amber-400" size={36} />
            <p className="mt-4 text-lg font-semibold">Lecture impossible</p>
            <p className="mt-2 text-sm text-zinc-400">
              {videoError === 'nofmpeg'
                ? 'Ce format n’est pas lu par le navigateur, et la conversion automatique demande ffmpeg sur le mini PC : sudo apt install ffmpeg, puis redémarrer le Videoclub.'
                : 'Le mini PC n’a pas réussi à préparer cette vidéo (fichier abîmé, ou trop de vidéos converties en même temps). Réessayez dans un instant.'}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              {videoError === 'failed' && (
                <button className="btn-light" onClick={() => load(request.current, timeRef.current)}>Réessayer</button>
              )}
              <button className="btn-secondary" onClick={() => navigate(info.backTo)}>Retour à la fiche</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BigButton({ label, onClick, children, big, shown }: { label: string; onClick: () => void; children: ReactNode; big?: boolean; shown: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`flex items-center justify-center rounded-full bg-black/50 text-white transition active:scale-90 ${big ? 'h-18 w-18' : 'h-13 w-13'} ${shown ? 'pointer-events-auto' : 'pointer-events-none opacity-0'}`}
    >
      {children}
    </button>
  );
}

function CtrlButton({ label, onClick, children, active }: { label: string; onClick: () => void; children: ReactNode; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-white/15 touch:h-11 touch:w-11 ${active ? 'text-brand-400' : 'text-white'}`}
    >
      {children}
    </button>
  );
}

function Popover({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="absolute bottom-12 right-0 z-10 max-h-[60dvh] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-white/10 bg-zinc-900/95 py-2 shadow-2xl backdrop-blur">
      <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">{title}</p>
      {children}
    </div>
  );
}

function MenuItem({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/10 touch:py-3">
      <Check size={16} className={selected ? 'text-brand-400' : 'invisible'} />
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}
