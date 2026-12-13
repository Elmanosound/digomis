import { useState, type FormEvent } from 'react';
import type { CollectionSummary } from '@digomis-videoclub/shared';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { Choice, Modal, ModalActions } from './Modal';
import { Spinner } from './Spinner';

/** Ajoute des films à une collection, nouvelle ou existante. */
export function CollectionDialog({ movieIds, onClose, onDone }: { movieIds: string[]; onClose: () => void; onDone: (collectionId: string) => void }) {
  const list = useApi<{ collections: CollectionSummary[] }>('/collections');
  const collections = list.data?.collections ?? [];
  const [chosen, setChosen] = useState<'new' | 'existing' | null>(null);
  const mode = chosen ?? (collections.length ? 'existing' : 'new');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(url: string, body: unknown) {
    setBusy(true);
    setError(null);
    try {
      onDone((await api<{ collectionId: string }>('POST', url, body)).collectionId);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (title.trim()) send('/admin/collections', { title: title.trim(), movieIds });
  }

  return (
    <Modal title={`Ajouter ${movieIds.length > 1 ? `${movieIds.length} films` : 'ce film'} à une collection`} onClose={onClose}>
      {list.loading && !list.data ? <Spinner /> : (
        <form onSubmit={submit}>
          {collections.length > 0 && (
            <Choice value={mode} onChange={setChosen} options={[{ value: 'existing', label: 'Existante' }, { value: 'new', label: 'Nouvelle' }]} />
          )}
          {mode === 'existing' ? (
            <ul className="max-h-[50dvh] overflow-y-auto rounded-lg border border-zinc-800">
              {collections.map((c) => (
                <li key={c.id}>
                  <button type="button" disabled={busy} onClick={() => send(`/admin/collections/${c.id}/movies`, { movieIds })}
                    className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left text-sm hover:bg-zinc-800 disabled:opacity-50">
                    <span className="min-w-0 truncate font-medium">{c.title}</span>
                    <span className="shrink-0 text-xs text-zinc-500">{c.movieCount} film{c.movieCount > 1 ? 's' : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <label className="label" htmlFor="collection-title">Nom de la collection</label>
              <input id="collection-title" className="input" autoFocus maxLength={200} placeholder="Ex. : Univers Marvel" value={title} onChange={(e) => setTitle(e.target.value)} />
            </>
          )}
          {(error || list.error) && <p className="mt-3 text-sm text-red-400">{error ?? list.error}</p>}
          <ModalActions onClose={onClose}>
            {mode === 'new' && <button className="btn-primary" disabled={busy || !title.trim()}>Créer</button>}
          </ModalActions>
        </form>
      )}
    </Modal>
  );
}
