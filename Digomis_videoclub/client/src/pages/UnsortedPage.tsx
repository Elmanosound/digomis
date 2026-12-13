import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Film, FolderCheck, Tv } from 'lucide-react';
import type { FileRef, LibraryFile } from '@digomis-videoclub/shared';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { Page } from '../components/Layout';
import { FolderChecklist, toggleAll } from '../components/FolderChecklist';
import { RemoveDialog } from '../components/RemoveDialog';
import { SelectionBar } from '../components/SelectionBar';
import { SeriesDialog } from '../components/SeriesDialog';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';

/** Vidéos d'une bibliothèque de séries dont le nom ne dit pas la série ou l'épisode. */
export function UnsortedPage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useApi<{ files: LibraryFile[] }>('/admin/unsorted');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<'series' | 'remove' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const files = data?.files ?? [];
  const refs = useMemo<FileRef[]>(() => [...selected].map((id) => ({ kind: 'unsorted', id })), [selected]);

  async function toMovies() {
    setBusy(true);
    setFailure(null);
    try {
      await api('POST', '/admin/organize/movies', { items: refs });
      setSelected(new Set());
    } catch (err) {
      setFailure((err as Error).message);
    } finally {
      setBusy(false);
      reload();
    }
  }

  return (
    <Page className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold sm:text-3xl">Vidéos à classer</h1>
      <p className="mt-1 text-zinc-400">Leur nom ne dit pas de quel épisode il s’agit. Choisissez-les, puis rangez-les dans une série ou dans les films, ou retirez-les.</p>
      {failure && <p className="mt-4 text-sm text-red-400">{failure}</p>}
      <div className="mt-6 space-y-5">
        {error ? <ErrorState message={error} onRetry={reload} />
          : loading && !data ? <Spinner />
            : !files.length ? <EmptyState icon={FolderCheck} title="Tout est classé" />
              : <FolderChecklist files={files} selected={selected} onToggle={(ids) => setSelected((s) => toggleAll(s, ids))} />}
      </div>
      {selected.size > 0 && (
        <SelectionBar count={selected.size} onCancel={() => setSelected(new Set())} onRemove={() => setDialog('remove')}>
          <button className="btn-secondary" disabled={busy} onClick={toMovies}><Film size={16} /> En films</button>
          <button className="btn-primary" disabled={busy} onClick={() => setDialog('series')}><Tv size={16} /> En série</button>
        </SelectionBar>
      )}
      {dialog === 'series' && <SeriesDialog files={refs} onClose={() => setDialog(null)} onDone={(id) => navigate(`/series/${id}`)} />}
      {dialog === 'remove' && (
        <RemoveDialog title={`Retirer ${refs.length} vidéo${refs.length > 1 ? 's' : ''} ?`} files={refs} onClose={() => setDialog(null)}
          onDone={() => { setDialog(null); setSelected(new Set()); reload(); }} />
      )}
    </Page>
  );
}
