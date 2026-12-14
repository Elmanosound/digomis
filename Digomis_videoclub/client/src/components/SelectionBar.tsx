import type { ReactNode } from 'react';
import { Trash2, X } from 'lucide-react';

/** Barre d'actions fixée en bas pendant une sélection (au-dessus des onglets sur téléphone). */
export function SelectionBar({ count, onCancel, onRemove, children }: {
  count: number;
  onCancel: () => void;
  /** Présent : bouton « Retirer » du catalogue. */
  onRemove?: () => void;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="h-24" />
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 border-t border-zinc-800 bg-zinc-900 px-4 py-3 shadow-2xl md:bottom-0 sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost -ml-3 px-2.5" onClick={onCancel} aria-label="Quitter la sélection"><X size={18} /></button>
          <p className="mr-auto text-sm text-zinc-300">{count ? `${count} choisi${count > 1 ? 's' : ''}` : 'Touchez des éléments'}</p>
          {onRemove && (
            <button type="button" className="btn-ghost text-red-400 hover:bg-red-500/10" disabled={!count} onClick={onRemove}><Trash2 size={16} /> Retirer</button>
          )}
          {children && <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1 max-sm:[&>*]:whitespace-nowrap max-sm:[&>*]:px-2 max-sm:[&>*]:text-sm">{children}</div>}
        </div>
      </div>
    </>
  );
}
