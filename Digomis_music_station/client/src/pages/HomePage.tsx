import { Link } from 'react-router-dom';
import { Music } from 'lucide-react';
import type { AlbumDetail, AlbumSummary, HomeData } from '@digomis-music/shared';
import { get } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useSession } from '../lib/auth';
import { usePlayer } from '../lib/player';
import { AlbumCard, Shelf } from '../components/Cards';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';
import { Page } from '../components/Layout';

/** Lance un album entier depuis une carte. */
export function usePlayAlbum() {
  const player = usePlayer();
  return async (album: AlbumSummary, shuffle = false) => {
    const detail = await get<AlbumDetail>(`/albums/${album.id}`);
    player.playTracks(detail.tracks, 0, { shuffle });
  };
}

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
}

export function HomePage() {
  const { user, isAdmin } = useSession();
  const { data, error, loading, reload } = useApi<HomeData>('/home');
  const playAlbum = usePlayAlbum();

  if (loading && !data) return <Page><Spinner /></Page>;
  if (error || !data) return <Page><ErrorState message={error ?? 'Erreur'} onRetry={reload} /></Page>;

  if (data.stats.tracks === 0) {
    return (
      <Page>
        <EmptyState icon={Music} title="Votre bibliothèque musicale est vide">
          {isAdmin ? (
            <>
              Ajoutez le dossier de musique du mini PC pour commencer.
              <div className="mt-6"><Link to="/admin/libraries" className="btn-primary">Ajouter une bibliothèque</Link></div>
            </>
          ) : (
            'Un administrateur doit d’abord ajouter un dossier de musique.'
          )}
        </EmptyState>
      </Page>
    );
  }

  return (
    <Page className="space-y-8 sm:space-y-10">
      <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-br from-brand-600/30 via-zinc-900 to-zinc-950 p-5 sm:p-8">
        <h1 className="text-2xl font-black tracking-tight sm:text-4xl">{greeting()} {user.firstName}</h1>
        <p className="mt-2 text-zinc-400">
          {data.stats.tracks.toLocaleString('fr-FR')} titres · {data.stats.albums.toLocaleString('fr-FR')} albums · {data.stats.artists.toLocaleString('fr-FR')} artistes
        </p>
      </div>

      {data.recentlyPlayed.length > 0 && (
        <Shelf title="Écoutés récemment" to="/history">
          {data.recentlyPlayed.map((a) => <AlbumCard key={a.id} album={a} onPlay={() => playAlbum(a)} />)}
        </Shelf>
      )}
      <Shelf title="Ajoutés récemment" to="/albums?sort=added">
        {data.recentlyAdded.map((a) => <AlbumCard key={a.id} album={a} onPlay={() => playAlbum(a)} />)}
      </Shelf>
      {data.discover.length > 0 && (
        <Shelf title="À redécouvrir">
          {data.discover.map((a) => <AlbumCard key={a.id} album={a} onPlay={() => playAlbum(a)} />)}
        </Shelf>
      )}
    </Page>
  );
}
