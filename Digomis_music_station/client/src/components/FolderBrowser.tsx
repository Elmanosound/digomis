import { useEffect, useState } from 'react';
import { ArrowUp, ChevronRight, Folder } from 'lucide-react';
import type { BrowseResult } from '@digomis-music/shared';
import { get } from '../lib/api';

/** Explorateur des dossiers du mini PC (choix d'une bibliothèque). */
export function FolderBrowser({ initial, onPick }: { initial: string; onPick: (path: string) => void }) {
  const [current, setCurrent] = useState<string>(initial);
  const [data, setData] = useState<BrowseResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    get<BrowseResult>(`/admin/fs/browse${current ? `?path=${encodeURIComponent(current)}` : ''}`)
      .then(setData)
      .catch((e) => {
        setError(e.message);
        if (current) setCurrent('');
      });
  }, [current]);

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2">
        <p className="truncate font-mono text-xs text-zinc-400">{data?.path ?? 'Racines'}</p>
        {data?.path && <button type="button" className="btn-primary px-3 py-1 text-xs" onClick={() => onPick(data.path!)}>Choisir ce dossier</button>}
      </div>
      {error && <p className="px-3 py-2 text-xs text-red-400">{error}</p>}
      <ul className="max-h-60 overflow-y-auto py-1 text-sm">
        {data?.path && (
          <li>
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 touch:py-3 text-zinc-400 hover:bg-zinc-900" onClick={() => setCurrent(data.parent ?? '')}>
              <ArrowUp size={14} /> Dossier parent
            </button>
          </li>
        )}
        {data?.dirs.map((d) => (
          <li key={d.path}>
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 touch:py-3 hover:bg-zinc-900" onClick={() => setCurrent(d.path)}>
              <Folder size={14} className="text-amber-400" /> <span className="flex-1 truncate text-left">{d.name}</span> <ChevronRight size={14} className="text-zinc-600" />
            </button>
          </li>
        ))}
        {data && data.dirs.length === 0 && <li className="px-3 py-2 text-xs text-zinc-500">Aucun sous-dossier.</li>}
      </ul>
    </div>
  );
}
