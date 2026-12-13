import { CheckCheck } from 'lucide-react';
import type { LibraryFile } from '@digomis-videoclub/shared';
import { formatBytes } from '../lib/format';

/** Ajoute ces éléments au choix, ou les en retire s'ils y sont déjà tous. */
export function toggleAll(selected: Set<string>, ids: string[]): Set<string> {
  const next = new Set(selected);
  const all = ids.every((id) => next.has(id));
  for (const id of ids) {
    if (all) next.delete(id);
    else next.add(id);
  }
  return next;
}

/** Fichiers à cocher, rangés par dossier. */
export function FolderChecklist({ files, selected, onToggle }: { files: LibraryFile[]; selected: Set<string>; onToggle: (ids: string[]) => void }) {
  const folders = new Map<string, LibraryFile[]>();
  for (const f of files) {
    const key = [f.libraryName, f.folder.replaceAll('\\', '/')].filter(Boolean).join(' / ');
    folders.set(key, [...(folders.get(key) ?? []), f]);
  }
  return [...folders].map(([folder, list]) => (
    <section key={folder} className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-2">
        <h2 className="min-w-0 break-words text-sm font-semibold">{folder}</h2>
        <button className="btn-ghost shrink-0 text-xs" onClick={() => onToggle(list.map((f) => f.id))}><CheckCheck size={14} /> Tout</button>
      </div>
      <ul>
        {list.map((f) => (
          <li key={f.id}>
            <label className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-white/5">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-500" checked={selected.has(f.id)} onChange={() => onToggle([f.id])} />
              <span className="min-w-0 flex-1 break-words text-sm">{f.fileName}</span>
              <span className="shrink-0 text-xs text-zinc-500">{formatBytes(f.fileSize)}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  ));
}
