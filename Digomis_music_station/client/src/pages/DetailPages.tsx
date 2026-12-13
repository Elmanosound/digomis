// Pages de détail : album, artiste.
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EyeOff, ListEnd, ListPlus, Pencil, Play, Shuffle } from 'lucide-react';
import type { AlbumDetail, ArtistDetail, Track } from '@digomis-music/shared';
import { useSession } from '../lib/auth';
import { useApi } from '../lib/hooks';
import type { CollectionInfo } from '../lib/offline';
import { applyUpdate } from '../lib/tracks';
import { usePlayer } from '../lib/player';
import { useToast } from '../lib/toast';
import { formatDuration, plural } from '../lib/format';
import { Cover } from '../components/Cover';
import { AlbumCard, CardGrid } from '../components/Cards';
import { TrackList } from '../components/TrackList';
import { AddToPlaylistModal } from '../components/AddToPlaylistModal';
import { DownloadButton } from '../components/DownloadButton';
import { EditAlbumDialog, EditArtistDialog } from '../components/EditDialogs';
import { RemoveDialog } from '../components/RemoveDialog';
import { ErrorState, Spinner } from '../components/Spinner';
import { Page } from '../components/Layout';
import { usePlayAlbum } from './HomePage';

/** En-tête commun : visuel, titres et actions de lecture. */
export function Hero({ art, kicker, title, meta, tracks, download }: {
  art: ReactNode; kicker: string; title: string; meta: ReactNode; tracks: Track[];
  /** Présent : bouton pour garder ces titres sur l'appareil. */
  download?: CollectionInfo;
}) {
  const { offline } = useSession();
  const player = usePlayer();
  const notify = useToast();
  const [adding, setAdding] = useState(false);
  return (
    <div className="mb-6 flex flex-col gap-5 sm:mb-8 sm:gap-6 sm:flex-row sm:items-end">
      <div className="w-44 shrink-0 self-center shadow-2xl sm:w-56 sm:self-auto">{art}</div>
      <div className="min-w-0 text-center sm:text-left">
        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">{kicker}</p>
        <h1 className="mt-1 break-words text-2xl font-black tracking-tight sm:text-5xl">{title}</h1>
        <div className="mt-3 text-sm text-zinc-300">{meta}</div>
        <div className="mt-5 flex flex-wrap justify-center gap-1.5 sm:mt-6 sm:gap-2 sm:justify-start">
          <button className="btn-primary rounded-full px-4 sm:px-6" disabled={!tracks.length} onClick={() => player.playTracks(tracks, 0, { shuffle: false })}>
            <Play size={18} fill="currentColor" /> Lecture
          </button>
          <button className="btn-secondary rounded-full px-3 sm:px-4" disabled={!tracks.length} title="Lecture aléatoire" aria-label="Lecture aléatoire" onClick={() => player.playTracks(tracks, 0, { shuffle: true })}>
            <Shuffle size={18} /> <span className="max-sm:hidden">Aléatoire</span>
          </button>
          <button className="btn-secondary rounded-full px-3 sm:px-4" disabled={!tracks.length} title="Ajouter à la file d’attente" aria-label="Ajouter à la file d’attente"
            onClick={() => { player.addToQueue(tracks); notify(`${plural(tracks.length, 'titre')} ajoutés à la file`); }}>
            <ListEnd size={18} />
          </button>
          {!offline && (
            <button className="btn-secondary rounded-full px-3 sm:px-4" disabled={!tracks.length} title="Ajouter à une playlist" aria-label="Ajouter à une playlist" onClick={() => setAdding(true)}>
              <ListPlus size={18} />
            </button>
          )}
          {download && <DownloadButton collection={download} tracks={tracks} />}
        </div>
      </div>
      {adding && <AddToPlaylistModal tracks={tracks} onClose={() => setAdding(false)} />}
    </div>
  );
}

/** Petites actions sous le titre (modifier, retirer…). */
const small = 'btn-ghost px-3 py-2 text-xs sm:px-2 sm:py-1';

export function AlbumPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useToast();
  const { isAdmin } = useSession();
  const [dialog, setDialog] = useState<'edit' | 'remove' | null>(null);
  const { data: a, error, loading, reload, setData } = useApi<AlbumDetail>(`/albums/${id}`);
  if (loading && !a) return <Page><Spinner /></Page>;
  if (error || !a) return <Page><ErrorState message={error ?? 'Album introuvable'} onRetry={reload} /></Page>;
  return (
    <Page>
      <Hero
        art={<Cover albumId={a.id} hasCover={a.hasCover} className="aspect-square rounded-xl" />}
        kicker="Album"
        title={a.title}
        meta={<>
          <Link to={`/artists/${a.artistId}`} className="font-semibold text-white hover:underline">{a.artistName}</Link>
          {a.year && <> · {a.year}</>}{a.genre && <> · {a.genre}</>} · {plural(a.tracks.length, 'titre')} · {formatDuration(a.tracks.reduce((s, t) => s + t.duration, 0))}
          {isAdmin && (
            <span className="flex justify-center gap-1 sm:ml-3 sm:inline-flex sm:align-middle">
              <button className={small} onClick={() => setDialog('edit')}><Pencil size={14} /> Modifier</button>
              <button className={`${small} text-red-400 hover:bg-red-500/10`} onClick={() => setDialog('remove')}><EyeOff size={14} /> Retirer</button>
            </span>
          )}
        </>}
        tracks={a.tracks}
        download={{ key: `album:${a.id}`, title: a.title, subtitle: a.artistName, coverAlbumIds: a.hasCover ? [a.id] : [] }}
      />
      <TrackList tracks={a.tracks} variant="album"
        onUpdate={(update) => {
          const tracks = applyUpdate(a.tracks, update).filter((t) => t.albumId === a.id);
          // Dernier titre retiré ou rangé ailleurs : l'album n'existe plus.
          if (tracks.length) setData({ ...a, tracks });
          else navigate('/albums', { replace: true });
        }} />
      {dialog === 'edit' && (
        <EditAlbumDialog album={a} onClose={() => setDialog(null)} onDone={({ albumId, merged }) => {
          setDialog(null);
          notify(merged ? 'Réuni avec l’album existant' : 'Album modifié');
          if (albumId !== a.id) navigate(`/albums/${albumId}`, { replace: true });
          else void reload();
        }} />
      )}
      {dialog === 'remove' && (
        <RemoveDialog title={`Retirer l’album « ${a.title} » de Music ?`} albumIds={[a.id]} onClose={() => setDialog(null)}
          onDone={() => { notify('Album retiré'); navigate('/albums', { replace: true }); }} />
      )}
    </Page>
  );
}

export function ArtistPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useToast();
  const { isAdmin } = useSession();
  const [editing, setEditing] = useState(false);
  const { data: ar, error, loading, reload, setData } = useApi<ArtistDetail>(`/artists/${id}`);
  const playAlbum = usePlayAlbum();
  if (loading && !ar) return <Page><Spinner /></Page>;
  if (error || !ar) return <Page><ErrorState message={error ?? 'Artiste introuvable'} onRetry={reload} /></Page>;
  const cover = ar.albums.find((a) => a.hasCover);
  return (
    <Page>
      <Hero
        art={<Cover albumId={cover?.id} hasCover={Boolean(cover)} icon="artist" className="aspect-square rounded-full" />}
        kicker="Artiste"
        title={ar.name}
        meta={<>
          {plural(ar.albums.length, 'album')}
          {isAdmin && <button className={`${small} ml-2`} onClick={() => setEditing(true)}><Pencil size={14} /> Modifier</button>}
        </>}
        tracks={ar.topTracks}
      />
      {ar.topTracks.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 text-xl font-bold">Titres populaires</h2>
          <TrackList tracks={ar.topTracks}
            onUpdate={(update) => setData({ ...ar, topTracks: applyUpdate(ar.topTracks, update) })} />
        </section>
      )}
      <h2 className="mb-4 text-xl font-bold">Discographie</h2>
      <CardGrid>{ar.albums.map((a) => <AlbumCard key={a.id} album={a} onPlay={() => playAlbum(a)} />)}</CardGrid>
      {editing && (
        <EditArtistDialog artist={ar} onClose={() => setEditing(false)} onDone={({ artistId, merged }) => {
          setEditing(false);
          notify(merged ? 'Réuni avec l’artiste existant' : 'Artiste modifié');
          if (artistId !== ar.id) navigate(`/artists/${artistId}`, { replace: true });
          else void reload();
        }} />
      )}
    </Page>
  );
}
