import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { FileRef } from '@digomis-videoclub/shared';
import { api } from '../lib/api';
import { Modal, ModalActions } from './Modal';

/** Nombre d'éléments accepté par requête côté serveur. */
const BATCH = 500;

/** Retire des éléments du catalogue ; leurs fichiers restent sur le disque. */
export function RemoveDialog({ title, files = [], seriesIds = [], warning, onClose, onDone }: {
  /** Ex. « Retirer 3 films du Videoclub ? » */
  title: string;
  files?: FileRef[];
  /** Séries entières. */
  seriesIds?: string[];
  /** Mise en garde propre à la page. */
  warning?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      for (let i = 0; i < files.length; i += BATCH) await api('POST', '/admin/ignored', { items: files.slice(i, i + BATCH) });
      for (let i = 0; i < seriesIds.length; i += BATCH) await api('POST', '/admin/ignored', { seriesIds: seriesIds.slice(i, i + BATCH) });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Retirer du Videoclub" onClose={onClose}>
      <p className="break-words font-medium">{title}</p>
      {warning && <p className="mt-3 text-sm text-amber-400">{warning}</p>}
      <p className="mt-3 text-sm text-zinc-300">
        Les fichiers restent sur le disque, et les prochains scans ne les remettront pas. Vous pourrez les retrouver dans
        « Bibliothèques », sous « retirés ».
      </p>
      <p className="mt-2 text-sm text-zinc-400">Les positions de lecture, « Ma liste », les collections, l’autorisation pour les enfants et le classement à la main de ces éléments seront oubliés.</p>
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <ModalActions onClose={onClose}>
        <button type="button" className="btn-primary" autoFocus disabled={busy} onClick={remove}><Trash2 size={16} /> {busy ? 'Retrait…' : 'Retirer'}</button>
      </ModalActions>
    </Modal>
  );
}
