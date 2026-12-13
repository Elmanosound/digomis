import { useEffect } from 'react';
import { CircleCheck, Download, LoaderCircle } from 'lucide-react';
import type { Track } from '@digomis-music/shared';
import { useSession } from '../lib/auth';
import { formatBytes } from '../lib/format';
import { NEEDS_HTTPS, download, offlineSupported, refreshDownload, removeDownload, useOffline, type CollectionInfo } from '../lib/offline';
import { useToast } from '../lib/toast';

/** Garder un album, une playlist ou ses favoris sur l'appareil. */
export function DownloadButton({ collection, tracks }: { collection: CollectionInfo; tracks: Track[] }) {
  const s = useOffline();
  const { offline } = useSession();
  const notify = useToast();
  const kept = s.collections.some((c) => c.key === collection.key);
  const total = new Set(tracks.map((t) => t.id)).size;
  const done = new Set(tracks.filter((t) => t.id in s.ready).map((t) => t.id)).size;

  // Playlist modifiée ou titre corrigé depuis : la copie de l'appareil suit.
  const content = JSON.stringify([collection, tracks]);
  useEffect(() => {
    if (kept && !offline) void refreshDownload(collection, tracks);
  }, [kept, offline, content]); // eslint-disable-line react-hooks/exhaustive-deps

  async function onClick() {
    if (!offlineSupported) return notify(NEEDS_HTTPS);
    if (!kept) {
      notify('Téléchargement : gardez Music ouvert jusqu’à la fin');
      await download(collection, tracks);
    } else if (confirm(`Supprimer « ${collection.title} » de cet appareil ?\n\nLa musique reste disponible sur le mini PC.`)) {
      await removeDownload(collection.key);
    }
  }

  const label = !kept ? `Télécharger pour écouter hors connexion (${formatBytes(tracks.reduce((n, t) => n + t.fileSize, 0))})`
    : done < total ? `Téléchargement : ${done} sur ${total}` : 'Téléchargé, supprimer de cet appareil';
  return (
    <button className="btn-secondary rounded-full px-3 sm:px-4" disabled={!total && !kept} title={label} aria-label={label} onClick={onClick}>
      {!kept ? <Download size={18} />
        : done < total ? <><LoaderCircle size={18} className={s.current ? 'animate-spin' : ''} /> <span className="text-sm tabular-nums">{done}/{total}</span></>
          : <CircleCheck size={18} className="text-brand-400" />}
    </button>
  );
}
