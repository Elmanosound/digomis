import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import type { FileEntry, SpaceId } from '@digomis-cloud/shared';
import { download, formatBytes, previewable, rawUrl } from '../lib/files';
import { isTouch } from '../lib/touch';
import { KindIcon } from './FileIcon';

/** Aperçu plein écran ; flèches ← → ou glissement du doigt pour passer au fichier voisin. */
export function Preview({ space, entries, index, onIndex, onClose }: {
  space: SpaceId; entries: FileEntry[]; index: number; onIndex: (i: number) => void; onClose: () => void;
}) {
  const e = entries[index];
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
      if (ev.key === 'ArrowRight' && index < entries.length - 1) onIndex(index + 1);
      if (ev.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, entries.length, onIndex, onClose]);

  useEffect(() => {
    setText(null);
    if (e?.kind !== 'text') return;
    if (e.size > 2_000_000) return setText('Fichier trop volumineux pour l’aperçu : téléchargez-le.');
    fetch(rawUrl(space, e.path)).then((r) => r.text()).then(setText).catch(() => setText('Lecture impossible.'));
  }, [e, space]);

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchEnd = (ev: React.TouchEvent) => {
    const from = touchStart.current;
    touchStart.current = null;
    // Pas sur une image agrandie au pincement : le doigt s'y déplace.
    if (!from || (window.visualViewport?.scale ?? 1) > 1.05) return;
    const dx = ev.changedTouches[0].clientX - from.x;
    const dy = ev.changedTouches[0].clientY - from.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && index < entries.length - 1) onIndex(index + 1);
    if (dx > 0 && index > 0) onIndex(index - 1);
  };

  if (!e) return null;
  const src = rawUrl(space, e.path);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]" onClick={onClose}>
      <header className="flex items-center gap-2 px-4 py-2 sm:gap-3 sm:py-3" onClick={(ev) => ev.stopPropagation()}>
        <KindIcon kind={e.kind} className="h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{e.name}</p>
          <p className="text-xs text-zinc-500">{formatBytes(e.size)} · {index + 1} / {entries.length}</p>
        </div>
        <button className="btn-ghost min-h-11" aria-label="Télécharger" onClick={() => download(() => rawUrl(space, e.path, true))}><Download size={18} /> <span className="hidden sm:inline">Télécharger</span></button>
        <button className="btn-ghost h-11 w-11 p-2" onClick={onClose} aria-label="Fermer"><X size={20} /></button>
      </header>

      <div className="relative flex min-h-0 flex-1 items-center justify-center p-2 sm:p-4" onClick={(ev) => ev.stopPropagation()}
        onTouchStart={(ev) => { touchStart.current = ev.touches.length === 1 && !(ev.target as HTMLElement).closest('video, audio, pre') ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY } : null; }}
        onTouchEnd={onTouchEnd}>
        {index > 0 && (
          <button className="absolute left-2 z-10 rounded-full bg-black/50 p-2.5 hover:bg-white/10" onClick={() => onIndex(index - 1)} aria-label="Précédent"><ChevronLeft /></button>
        )}
        {e.kind === 'image' && <img key={e.path} src={src} alt={e.name} className="max-h-full max-w-full object-contain" />}
        {e.kind === 'video' && <video key={e.path} src={src} controls autoPlay playsInline className="max-h-full max-w-full" />}
        {e.kind === 'audio' && <audio key={e.path} src={src} controls autoPlay className="w-full max-w-lg" />}
        {e.kind === 'pdf' && isTouch() && (
          // Les navigateurs de téléphone n'affichent pas un PDF dans une page : on l'ouvre dans leur lecteur.
          <div className="text-center">
            <KindIcon kind={e.kind} className="mx-auto h-20 w-20" />
            <a href={src} target="_blank" rel="noreferrer" className="btn-primary mt-6">Ouvrir le PDF</a>
          </div>
        )}
        {e.kind === 'pdf' && !isTouch() && <iframe key={e.path} src={src} title={e.name} className="h-full w-full max-w-5xl rounded-lg bg-white" />}
        {e.kind === 'text' && (
          <pre className="h-full w-full max-w-5xl overflow-auto whitespace-pre-wrap rounded-lg bg-zinc-900 p-4 font-mono text-sm text-zinc-200">{text ?? 'Chargement…'}</pre>
        )}
        {!previewable(e.kind) && (
          <div className="text-center">
            <KindIcon kind={e.kind} className="mx-auto h-20 w-20" />
            <p className="mt-4 text-zinc-400">Pas d’aperçu pour ce type de fichier.</p>
            <button className="btn-primary mt-4" onClick={() => download(() => rawUrl(space, e.path, true))}><Download size={16} /> Télécharger</button>
          </div>
        )}
        {index < entries.length - 1 && (
          <button className="absolute right-2 z-10 rounded-full bg-black/50 p-2.5 hover:bg-white/10" onClick={() => onIndex(index + 1)} aria-label="Suivant"><ChevronRight /></button>
        )}
      </div>
    </div>
  );
}
