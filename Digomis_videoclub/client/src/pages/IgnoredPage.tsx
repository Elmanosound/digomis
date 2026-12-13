import { useState } from 'react';
import { EyeOff, Undo2 } from 'lucide-react';
import type { LibraryFile } from '@digomis-videoclub/shared';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { Page } from '../components/Layout';
import { FolderChecklist, toggleAll } from '../components/FolderChecklist';
import { SelectionBar } from '../components/SelectionBar';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';

/** Fichiers retirés à la main : toujours sur le disque, mais ignorés par les scans. */
export function IgnoredPage() {
  const { data, error, loading, reload } = useApi<{ files: LibraryFile[] }>('/admin/ignored');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const files = data?.files ?? [];

  async function restore() {
    setBusy(true);
    setFailure(null);
    try {
      const ids = [...selected];
      for (let i = 0; i < ids.length; i += 500) await api('POST', '/admin/ignored/restore', { ids: ids.slice(i, i + 500) });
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
      <h1 className="text-2xl font-bold sm:text-3xl">Fichiers retirés</h1>
      <p className="mt-1 text-zinc-400">Ils sont toujours sur le disque, mais les scans les ignorent. Choisissez ceux à remettre dans le Videoclub.</p>
      {failure && <p className="mt-4 text-sm text-red-400">{failure}</p>}
      <div className="mt-6 space-y-5">
        {error ? <ErrorState message={error} onRetry={reload} />
          : loading && !data ? <Spinner />
            : !files.length ? <EmptyState icon={EyeOff} title="Aucun fichier retiré" />
              : <FolderChecklist files={files} selected={selected} onToggle={(ids) => setSelected((s) => toggleAll(s, ids))} />}
      </div>
      {selected.size > 0 && (
        <SelectionBar count={selected.size} onCancel={() => setSelected(new Set())}>
          <button className="btn-primary" disabled={busy} onClick={restore}><Undo2 size={16} /> {busy ? 'Remise…' : 'Remettre'}</button>
        </SelectionBar>
      )}
    </Page>
  );
}
