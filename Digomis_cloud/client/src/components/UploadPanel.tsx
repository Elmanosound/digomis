import { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Loader2, X } from 'lucide-react';
import { useUploads } from '../lib/upload';
import { formatBytes } from '../lib/files';

/** Panneau des envois en cours, en bas à droite. */
export function UploadPanel() {
  const { items, cancel, clearFinished } = useUploads();
  const [open, setOpen] = useState(() => !window.matchMedia('(max-width: 767px)').matches);
  if (!items.length) return null;

  const active = items.filter((i) => i.status === 'uploading' || i.status === 'queued');
  const errors = items.filter((i) => i.status === 'error');
  const total = items.reduce((s, i) => s + i.size, 0);
  const loaded = items.reduce((s, i) => s + (i.status === 'done' ? i.size : i.loaded), 0);
  const pct = total ? Math.round((loaded / total) * 100) : 100;

  return (
    <div className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 md:inset-x-auto md:bottom-4 md:right-4 md:w-[22rem] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {active.length ? `Envoi de ${active.length} fichier${active.length > 1 ? 's' : ''}… ${pct} %` : errors.length ? `${errors.length} envoi(s) en échec` : 'Envois terminés'}
          </p>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-zinc-800">
            <div className="h-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <button className="btn-ghost p-1 touch:p-2.5" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Réduire' : 'Agrandir'}>{open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}</button>
        {!active.length && <button className="btn-ghost p-1 touch:p-2.5" onClick={clearFinished} aria-label="Fermer"><X size={16} /></button>}
      </div>
      {open && (
        <ul className="max-h-40 overflow-y-auto md:max-h-64 py-1 text-sm">
          {items.slice().reverse().map((i) => (
            <li key={i.id} className="flex items-center gap-2 px-4 py-1.5">
              {i.status === 'done' ? <CheckCircle2 size={16} className="shrink-0 text-emerald-400" />
                : i.status === 'error' ? <AlertCircle size={16} className="shrink-0 text-red-400" />
                  : i.status === 'cancelled' ? <X size={16} className="shrink-0 text-zinc-500" />
                    : <Loader2 size={16} className="shrink-0 animate-spin text-brand-400" />}
              <div className="min-w-0 flex-1">
                <p className="truncate">{i.relativePath}</p>
                <p className="truncate text-xs text-zinc-500">
                  {i.status === 'error' ? i.error : i.status === 'uploading' ? `${formatBytes(i.loaded)} / ${formatBytes(i.size)}` : i.status === 'queued' ? 'En attente' : i.status === 'cancelled' ? 'Annulé' : formatBytes(i.size)}
                </p>
              </div>
              {(i.status === 'uploading' || i.status === 'queued') && (
                <button className="p-1 text-zinc-500 hover:text-white touch:p-2.5" onClick={() => cancel(i.id)} aria-label="Annuler"><X size={14} /></button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
