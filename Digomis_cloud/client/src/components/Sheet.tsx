import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Panneau qui monte du bas de l'écran (menus sur téléphone). */
export function Sheet({ title, onClose, children }: { title?: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // React fait remonter les clics jusqu'au composant parent malgré le portail : on les arrête ici.
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        className="max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-zinc-800 bg-zinc-900 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="sticky top-0 z-10 bg-zinc-900 pt-2.5">
          <div className="mx-auto h-1 w-10 rounded-full bg-zinc-700" />
          {title ? <div className="border-b border-zinc-800 px-5 py-3">{title}</div> : <div className="h-2" />}
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Ligne d'un panneau : assez haute pour le doigt. */
export const sheetRow = 'flex min-h-12 w-full items-center gap-4 px-5 py-2.5 text-left text-[15px] text-zinc-200 active:bg-zinc-800';
