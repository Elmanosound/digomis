import { useMemo, useState } from 'react';
import { Copy, FolderCheck, ListChecks } from 'lucide-react';
import type { DuplicateGroup, DuplicatesData, FileRef } from '@digomis-videoclub/shared';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { formatBytes } from '../lib/format';
import { Page } from '../components/Layout';
import { toggleAll } from '../components/FolderChecklist';
import { RemoveDialog } from '../components/RemoveDialog';
import { SelectionBar } from '../components/SelectionBar';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';

const PAGE_SIZE = 40;
const sum = (files: DuplicateGroup['files']) => files.reduce((n, f) => n + Number(f.fileSize), 0);

/** Vidéos présentes en plusieurs exemplaires : choisir celles à retirer. */
export function DuplicatesPage() {
  const { data, error, loading, reload } = useApi<DuplicatesData>('/admin/duplicates');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(PAGE_SIZE);
  const [removing, setRemoving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const groups = data?.groups ?? [];
  const refs = useMemo<FileRef[]>(
    () => (data?.groups ?? []).flatMap((g) => g.files).filter((f) => selected.has(f.id)).map(({ kind, id }) => ({ kind, id })),
    [data, selected],
  );
  // Le plus gros fichier vient en tête : c'est lui qu'on garde.
  const extra = groups.reduce((n, g) => n + sum(g.files.slice(1)), 0);
  const emptied = groups.filter((g) => g.files.every((f) => selected.has(f.id))).length;

  async function run(work: () => Promise<unknown>) {
    setFailure(null);
    try {
      await work();
    } catch (err) {
      setFailure((err as Error).message);
    }
    reload();
  }

  return (
    <Page className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold sm:text-3xl">Doublons</h1>
      <p className="mt-1 text-zinc-400">Le même film, le même épisode ou le même fichier, présent plusieurs fois. Retirez les copies en trop : les fichiers restent sur le disque.</p>
      {groups.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-zinc-300">{groups.length} vidéo{groups.length > 1 ? 's' : ''} en plusieurs exemplaires, {formatBytes(extra)} en trop.</p>
          <button className="btn-secondary py-2 text-sm" onClick={() => setSelected(new Set(groups.flatMap((g) => g.files.slice(1).map((f) => f.id))))}>
            <ListChecks size={16} /> Choisir toutes les copies en trop
          </button>
        </div>
      )}
      {(data?.keptCount ?? 0) > 0 && (
        <p className="mt-3 text-sm text-zinc-500">
          {data!.keptCount} groupe{data!.keptCount > 1 ? 's' : ''} masqué{data!.keptCount > 1 ? 's' : ''}.{' '}
          <button className="text-brand-400 hover:underline" onClick={() => run(() => api('DELETE', '/admin/duplicates/kept'))}>Tout réafficher</button>
        </p>
      )}
      {failure && <p className="mt-4 text-sm text-red-400">{failure}</p>}

      <div className="mt-6 space-y-4">
        {error ? <ErrorState message={error} onRetry={reload} />
          : loading && !data ? <Spinner />
            : !groups.length ? <EmptyState icon={FolderCheck} title="Aucun doublon" />
              : groups.slice(0, shown).map((g) => (
                <section key={g.key} className="card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-zinc-800 px-4 py-2">
                    <h2 className="min-w-0 break-words text-sm font-semibold">{g.title}</h2>
                    <span className="flex items-center gap-1.5 text-xs text-zinc-400"><Copy size={12} /> {g.kind === 'same' ? 'Fichiers identiques' : 'Versions différentes'}</span>
                  </div>
                  <ul>
                    {g.files.map((f, i) => (
                      <li key={f.id}>
                        <label className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-white/5">
                          <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-500" checked={selected.has(f.id)} onChange={() => setSelected((s) => toggleAll(s, [f.id]))} />
                          <span className="min-w-0 flex-1 text-sm">
                            <span className="block break-words">{f.fileName}</span>
                            <span className="block break-words text-xs text-zinc-500">{[f.libraryName, f.folder.replaceAll('\\', '/')].filter(Boolean).join(' / ')}</span>
                          </span>
                          <span className="shrink-0 text-right text-xs text-zinc-400">
                            {formatBytes(f.fileSize)}
                            {i === 0 && g.kind === 'version' && <span className="block text-brand-400">le plus gros</span>}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <div className="border-t border-zinc-800 px-2 py-1 text-right">
                    <button className="btn-ghost py-1.5 text-xs" onClick={() => run(() => api('POST', '/admin/duplicates/kept', { key: g.key }))}>Ce ne sont pas des doublons</button>
                  </div>
                </section>
              ))}
        {groups.length > shown && (
          <div className="flex justify-center"><button className="btn-secondary" onClick={() => setShown((n) => n + PAGE_SIZE)}>Afficher plus</button></div>
        )}
      </div>

      {refs.length > 0 && <SelectionBar count={refs.length} onCancel={() => setSelected(new Set())} onRemove={() => setRemoving(true)} />}
      {removing && (
        <RemoveDialog title={`Retirer ${refs.length} fichier${refs.length > 1 ? 's' : ''} ?`} files={refs} onClose={() => setRemoving(false)}
          warning={emptied ? `Attention : pour ${emptied} vidéo${emptied > 1 ? 's' : ''}, vous avez choisi tous les exemplaires. ${emptied > 1 ? 'Elles disparaîtront' : 'Elle disparaîtra'} du Videoclub.` : undefined}
          onDone={() => { setRemoving(false); setSelected(new Set()); reload(); }} />
      )}
    </Page>
  );
}
