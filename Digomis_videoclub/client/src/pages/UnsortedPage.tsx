import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCheck, Film, FolderCheck, Tv } from 'lucide-react';
import type { FileRef, UnsortedFile } from '@digomis-videoclub/shared';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { formatBytes } from '../lib/format';
import { Page } from '../components/Layout';
import { SelectionBar } from '../components/SelectionBar';
import { SeriesDialog } from '../components/SeriesDialog';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';

/** Vidéos d'une bibliothèque de séries dont le nom ne dit pas la série ou l'épisode. */
export function UnsortedPage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useApi<{ files: UnsortedFile[] }>('/admin/unsorted');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const files = data?.files ?? [];
  const refs = useMemo<FileRef[]>(() => [...selected].map((id) => ({ kind: 'unsorted', id })), [selected]);

  const toggle = (ids: string[]) =>
    setSelected((s) => {
      const next = new Set(s);
      const all = ids.every((id) => next.has(id));
      for (const id of ids) all ? next.delete(id) : next.add(id);
      return next;
    });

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

  const folders = new Map<string, UnsortedFile[]>();
  for (const f of files) {
    const key = [f.libraryName, f.folder.replaceAll('\\', '/')].filter(Boolean).join(' / ');
    folders.set(key, [...(folders.get(key) ?? []), f]);
  }

  return (
    <Page className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold sm:text-3xl">Vidéos à classer</h1>
      <p className="mt-1 text-zinc-400">Leur nom ne dit pas de quel épisode il s’agit. Choisissez-les, puis rangez-les dans une série ou dans les films.</p>
      {failure && <p className="mt-4 text-sm text-red-400">{failure}</p>}
      <div className="mt-6 space-y-5">
        {error ? <ErrorState message={error} onRetry={reload} />
          : loading && !data ? <Spinner />
            : !files.length ? <EmptyState icon={FolderCheck} title="Tout est classé" />
              : [...folders].map(([folder, list]) => (
                <section key={folder} className="card overflow-hidden">
                  <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-2">
                    <h2 className="min-w-0 break-words text-sm font-semibold">{folder}</h2>
                    <button className="btn-ghost shrink-0 text-xs" onClick={() => toggle(list.map((f) => f.id))}><CheckCheck size={14} /> Tout</button>
                  </div>
                  <ul>
                    {list.map((f) => (
                      <li key={f.id}>
                        <label className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-white/5">
                          <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-500" checked={selected.has(f.id)} onChange={() => toggle([f.id])} />
                          <span className="min-w-0 flex-1 break-words text-sm">{f.fileName}</span>
                          <span className="shrink-0 text-xs text-zinc-500">{formatBytes(f.fileSize)}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
      </div>
      {selected.size > 0 && (
        <SelectionBar count={selected.size} onCancel={() => setSelected(new Set())}>
          <button className="btn-secondary" disabled={busy} onClick={toMovies}><Film size={16} /> En films</button>
          <button className="btn-primary" disabled={busy} onClick={() => setDialog(true)}><Tv size={16} /> En série</button>
        </SelectionBar>
      )}
      {dialog && <SeriesDialog files={refs} onClose={() => setDialog(false)} onDone={(id) => navigate(`/series/${id}`)} />}
    </Page>
  );
}
