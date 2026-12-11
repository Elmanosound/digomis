import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, SkipForward } from 'lucide-react';
import type { MediaKind, PlaybackInfo } from '@digomis-videoclub/shared';
import { api } from '../lib/api';
import { Spinner } from '../components/Spinner';

const SAVE_EVERY_S = 10;

export function PlayerPage() {
  const { kind, id } = useParams<{ kind: MediaKind; id: string }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [info, setInfo] = useState<PlaybackInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [videoError, setVideoError] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const lastSaved = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    setInfo(null);
    setVideoError(false);
    setShowNext(false);
    api<PlaybackInfo>('POST', `/playback/${kind}/${id}`)
      .then(setInfo)
      .catch((e) => setError(e.message));
  }, [kind, id]);

  const save = useCallback(
    (opts: { keepalive?: boolean } = {}) => {
      const v = videoRef.current;
      if (!v || !info || !Number.isFinite(v.duration) || v.duration === 0) return;
      lastSaved.current = v.currentTime;
      api('PUT', '/progress', { kind: info.kind, id: info.id, position: v.currentTime, duration: v.duration }, opts).catch(() => {});
    },
    [info],
  );

  // Sauvegarde en quittant la page (onglet fermé, retour arrière…).
  useEffect(() => {
    const onHide = () => save({ keepalive: true });
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      save({ keepalive: true });
    };
  }, [save]);

  // Barre de titre masquée après 3 s d'inactivité.
  const poke = useCallback(() => {
    setChromeVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!videoRef.current?.paused) setChromeVisible(false);
    }, 3000);
  }, []);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black text-center">
        <p>{error}</p>
        <button className="btn-secondary" onClick={() => navigate(-1)}>Retour</button>
      </div>
    );
  }
  if (!info) return <div className="bg-black"><Spinner fullscreen /></div>;

  const restart = params.get('restart') === '1';
  const goNext = () => info.next && navigate(`/watch/${info.next.kind}/${info.next.id}`, { replace: true });

  return (
    <div className="fixed inset-0 bg-black" onMouseMove={poke} onTouchStart={poke}>
      <video
        key={info.id}
        ref={videoRef}
        src={info.streamUrl}
        className="h-full w-full"
        controls
        autoPlay
        playsInline
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          // Reprise, sauf si l'on était à moins de 30 s de la fin.
          if (!restart && info.startPosition > 15 && info.startPosition < v.duration - 30) v.currentTime = info.startPosition;
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (Math.abs(v.currentTime - lastSaved.current) >= SAVE_EVERY_S) save();
          if (info.next) setShowNext(v.duration - v.currentTime < 40);
        }}
        onPause={() => {
          save();
          setChromeVisible(true);
        }}
        onPlay={poke}
        onEnded={() => {
          save();
          if (info.next) goNext();
        }}
        onError={() => setVideoError(true)}
      >
        {info.subtitles.map((s, i) => (
          <track key={s.index} kind="subtitles" src={s.url} srcLang={s.lang} label={s.label} default={i === 0 && s.lang === 'fr'} />
        ))}
      </video>

      {/* Barre de titre */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 to-transparent p-4 transition-opacity duration-300 sm:p-6 ${chromeVisible ? 'opacity-100' : 'opacity-0'}`}
      >
        <div className="pointer-events-auto flex items-center gap-4">
          <button onClick={() => navigate(info.backTo)} className="flex h-10 w-10 items-center justify-center rounded-full bg-black/40 hover:bg-white/20" aria-label="Retour">
            <ArrowLeft />
          </button>
          <div className="min-w-0">
            <p className="truncate font-semibold sm:text-lg">{info.title}</p>
            {info.subtitle && <p className="truncate text-sm text-zinc-300">{info.subtitle}</p>}
          </div>
        </div>
      </div>

      {showNext && info.next && (
        <button onClick={goNext} className="btn-light absolute bottom-24 right-6 shadow-2xl">
          <SkipForward size={18} /> Épisode suivant
        </button>
      )}

      {videoError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-6">
          <div className="max-w-md text-center">
            <AlertTriangle className="mx-auto text-amber-400" size={36} />
            <p className="mt-4 text-lg font-semibold">Lecture impossible dans ce navigateur</p>
            <p className="mt-2 text-sm text-zinc-400">
              Le format de ce fichier (souvent MKV avec un son AC3/DTS ou une vidéo HEVC) n’est pas lu nativement par le navigateur.
              Les fichiers MP4 (H.264 + AAC) fonctionnent partout. Le transcodage automatique est prévu dans une prochaine version.
            </p>
            <button className="btn-secondary mt-6" onClick={() => navigate(info.backTo)}>Retour à la fiche</button>
          </div>
        </div>
      )}
    </div>
  );
}
