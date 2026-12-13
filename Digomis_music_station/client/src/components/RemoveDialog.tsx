import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { usePlayer } from '../lib/player';
import { usePlaylists } from '../lib/playlists';
import { Modal, ModalActions } from './Modal';

/** Nombre d'éléments accepté par requête côté serveur. */
const BATCH = 500;

/** Retire des titres ou des albums entiers du catalogue ; leurs fichiers restent sur le disque. */
export function RemoveDialog({ title, trackIds = [], albumIds = [], onClose, onDone }: {
  /** Ex. « Retirer 3 albums de Music ? » */
  title: string;
  trackIds?: string[];
  albumIds?: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const player = usePlayer();
  const { reload } = usePlaylists();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      for (let i = 0; i < trackIds.length; i += BATCH) await api('POST', '/admin/ignored', { trackIds: trackIds.slice(i, i + BATCH) });
      for (let i = 0; i < albumIds.length; i += BATCH) await api('POST', '/admin/ignored', { albumIds: albumIds.slice(i, i + BATCH) });
      player.dropTracks((t) => trackIds.includes(t.id) || albumIds.includes(t.albumId));
      void reload().catch(() => {});
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Retirer de Music" onClose={onClose}>
      <p className="break-words font-medium">{title}</p>
      <p className="mt-3 text-sm text-zinc-300">
        Les fichiers restent sur le disque, et les prochains scans ne les remettront pas. Vous pourrez les retrouver dans
        « Bibliothèques », sous « retirés ».
      </p>
      <p className="mt-2 text-sm text-zinc-400">Ces titres disparaîtront aussi des favoris, des playlists et de l’historique de toute la maison.</p>
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <ModalActions onClose={onClose}>
        <button type="button" className="btn-primary" autoFocus disabled={busy} onClick={remove}><Trash2 size={16} /> {busy ? 'Retrait…' : 'Retirer'}</button>
      </ModalActions>
    </Modal>
  );
}
