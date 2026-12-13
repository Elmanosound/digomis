// Titres gardés sur l'appareil : seules pages disponibles hors connexion.
import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Download, Trash2 } from 'lucide-react';
import { useSession } from '../lib/auth';
import { formatBytes, plural } from '../lib/format';
import { NEEDS_HTTPS, offlineSupported, readyTracks, removeDownload, useOffline } from '../lib/offline';
import { PlaylistCover } from '../components/Cover';
import { EmptyState } from '../components/EmptyState';
import { Page } from '../components/Layout';
import { Spinner } from '../components/Spinner';
import { TrackList } from '../components/TrackList';
import { Hero } from './DetailPages';

export function DownloadsPage() {
  const s = useOffline();
  const { offline } = useSession();
  const [free, setFree] = useState<number | null>(null);
  const count = Object.keys(s.ready).length;
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setFree(Math.max(0, (e.quota ?? 0) - (e.usage ?? 0))), () => {});
  }, [count]);
  if (!s.loaded) return <Page><Spinner /></Page>;

  return (
    <Page className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold sm:text-3xl">Téléchargés</h1>
      <p className="mt-1 text-sm text-zinc-400">
        {plural(count, 'titre')} sur cet appareil{count > 0 && ` · ${formatBytes(Object.values(s.ready).reduce((a, b) => a + b, 0))}`}
        {free !== null && free > 0 && <> · environ {formatBytes(free)} disponibles</>}
      </p>
      {s.error && <p className="mt-3 text-sm text-amber-400">{s.error}</p>}
      {s.collections.length === 0 ? (
        <EmptyState icon={Download} title="Rien de téléchargé">
          {offlineSupported ? 'Ouvrez un album, une playlist ou vos favoris, puis touchez la flèche vers le bas.' : `${NEEDS_HTTPS}.`}
        </EmptyState>
      ) : (
        <ul className="mt-6 space-y-2">
          {s.collections.map((c) => {
            const done = c.trackIds.filter((id) => id in s.ready).length;
            return (
              <li key={c.key} className="card flex items-center gap-2 p-2">
                <Link to={`/downloads/${encodeURIComponent(c.key)}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <PlaylistCover albumIds={c.coverAlbumIds} className="h-14 w-14 shrink-0 rounded-lg" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.title}</span>
                    <span className="block truncate text-sm text-zinc-400">
                      {c.subtitle && `${c.subtitle} · `}{done < c.trackIds.length ? `${done} sur ${plural(c.trackIds.length, 'titre')}` : plural(done, 'titre')}
                    </span>
                  </span>
                </Link>
                <button className="btn-ghost p-3 text-red-400 hover:bg-red-500/10" aria-label={`Supprimer ${c.title} de cet appareil`}
                  onClick={() => confirm(`Supprimer « ${c.title} » de cet appareil ?${offline ? '\n\nVous ne pourrez le télécharger à nouveau qu’une fois reconnecté.' : ''}`) && void removeDownload(c.key)}>
                  <Trash2 size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}

/** Un téléchargement ; `prefix` quand l'adresse est celle de la page en ligne (ex. /albums/<id>). */
export function DownloadPage({ prefix = '' }: { prefix?: string }) {
  const s = useOffline();
  const key = prefix + (useParams().id ?? '');
  const c = s.collections.find((x) => x.key === key);
  if (!s.loaded) return <Page><Spinner /></Page>;
  if (!c) return <Navigate to="/downloads" replace />;
  const tracks = readyTracks(s, key);
  const missing = c.trackIds.length - tracks.length;
  return (
    <Page>
      <Hero
        art={<PlaylistCover albumIds={c.coverAlbumIds} className="aspect-square rounded-xl" />}
        kicker="Téléchargé"
        title={c.title}
        meta={<>{c.subtitle && `${c.subtitle} · `}{plural(tracks.length, 'titre')}{missing > 0 && ` (${missing} pas encore téléchargé${missing > 1 ? 's' : ''})`}</>}
        tracks={tracks}
      />
      <TrackList tracks={tracks} variant={key.startsWith('album:') ? 'album' : 'mixed'} />
    </Page>
  );
}
