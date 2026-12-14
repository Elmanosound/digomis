import { useState } from 'react';
import { Baby, Ban } from 'lucide-react';
import { api } from '../lib/api';
import { Modal } from './Modal';

/** Nombre d'éléments accepté par requête côté serveur. */
const BATCH = 500;

/** Autoriser des films ou des séries aux comptes enfants, ou les leur cacher. */
export function KidsDialog({ what, movieIds = [], seriesIds = [], onClose, onDone }: {
  /** Ex. « 3 films ». */
  what: string;
  movieIds?: string[];
  seriesIds?: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(allowed: boolean) {
    setBusy(true);
    setError(null);
    try {
      for (let i = 0; i < movieIds.length; i += BATCH) await api('POST', '/admin/kids', { movieIds: movieIds.slice(i, i + BATCH), allowed });
      for (let i = 0; i < seriesIds.length; i += BATCH) await api('POST', '/admin/kids', { seriesIds: seriesIds.slice(i, i + BATCH), allowed });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Comptes enfants" onClose={onClose}>
      <p className="font-medium">{what}</p>
      <p className="mt-3 text-sm text-zinc-300">
        Un compte « Enfant » ne voit que ce qui est autorisé ici. Pour une série, cela vaut pour tous ses épisodes, y compris ceux ajoutés plus tard.
      </p>
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <button type="button" className="btn-secondary sm:order-first" disabled={busy} onClick={() => save(false)}><Ban size={16} /> Ne pas autoriser</button>
        <button type="button" className="btn-primary max-sm:order-first" disabled={busy} onClick={() => save(true)}><Baby size={16} /> Autoriser</button>
      </div>
    </Modal>
  );
}
