import type { ReactNode } from 'react';
import { X } from 'lucide-react';

/** Barre d'actions pendant une sélection : reste en bas de la page, au-dessus du lecteur. */
export function SelectionBar({ count, onCancel, children }: { count: number; onCancel: () => void; children?: ReactNode }) {
  return (
    <div className="sticky bottom-3 z-20 mt-6 flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 shadow-2xl">
      <button type="button" className="btn-ghost px-2.5" onClick={onCancel} aria-label="Quitter la sélection"><X size={18} /></button>
      <p className="mr-auto min-w-0 truncate text-sm text-zinc-300">{count ? `${count} choisi${count > 1 ? 's' : ''}` : 'Touchez des éléments'}</p>
      {children}
    </div>
  );
}
