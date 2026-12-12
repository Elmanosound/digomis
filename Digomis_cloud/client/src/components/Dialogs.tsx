import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Check, ChevronRight, Copy, Folder, HardDrive, Link2, Users, X } from 'lucide-react';
import clsx from 'clsx';
import type { FolderListing, ShareLink, SpaceId } from '@digomis-cloud/shared';
import { api, get } from '../lib/api';
import { copyText, spaceLabel } from '../lib/files';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-[6vh] sm:pt-[12vh] backdrop-blur-sm" onClick={onClose}>
      <div className={clsx('card w-full bg-zinc-900 p-5', wide ? 'max-w-lg' : 'max-w-sm')} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="truncate font-semibold">{title}</h2>
          <button className="btn-ghost p-1.5 touch:-m-1 touch:p-2.5" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Saisie d'un nom (nouveau dossier, renommer). Sélectionne le nom sans l'extension. */
export function NameDialog({ title, initial = '', submitLabel, onSubmit, onClose }: {
  title: string; initial?: string; submitLabel: string; onSubmit: (name: string) => Promise<void>; onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(name.trim());
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <input
          className="input"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => {
            const dot = initial.lastIndexOf('.');
            e.currentTarget.setSelectionRange(0, dot > 0 ? dot : initial.length);
          }}
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Annuler</button>
          <button className="btn-primary" disabled={busy || !name.trim()}>{submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Choix d'un dossier de destination (dans l'un ou l'autre espace). */
export function MoveDialog({ count, initialSpace, onSubmit, onClose }: {
  count: number; initialSpace: SpaceId; onSubmit: (space: SpaceId, path: string, copy: boolean) => Promise<void>; onClose: () => void;
}) {
  const [space, setSpace] = useState<SpaceId>(initialSpace);
  const [path, setPath] = useState('/');
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setListing(null);
    get<FolderListing>(`/files/${space}?path=${encodeURIComponent(path)}`).then(setListing).catch((e) => setError(e.message));
  }, [space, path]);

  const crumbs = path.split('/').filter(Boolean);

  async function go(copy: boolean) {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(space, path, copy);
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title={`Déplacer ou copier ${count > 1 ? `${count} éléments` : 'l’élément'}`} onClose={onClose} wide>
      <div className="mb-3 flex gap-2">
        {(['me', 'shared'] as const).map((s) => (
          <button key={s} onClick={() => { setSpace(s); setPath('/'); }}
            className={clsx('flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm', space === s ? 'border-brand-500 bg-brand-500/10' : 'border-zinc-800 hover:border-zinc-700')}>
            {s === 'me' ? <HardDrive size={16} /> : <Users size={16} />} {spaceLabel(s)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1 text-sm text-zinc-400">
        <button className="hover:text-white" onClick={() => setPath('/')}>{spaceLabel(space)}</button>
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1">
            <ChevronRight size={14} />
            <button className="hover:text-white" onClick={() => setPath('/' + crumbs.slice(0, i + 1).join('/'))}>{c}</button>
          </span>
        ))}
      </div>
      <ul className="mt-2 h-[min(16rem,45dvh)] overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 py-1 text-sm">
        {listing?.entries.filter((e) => e.isDir).map((e) => (
          <li key={e.path}>
            <button className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-zinc-900 touch:py-3" onClick={() => setPath(e.path)}>
              <Folder size={16} className="text-sky-400" /> <span className="flex-1 truncate text-left">{e.name}</span> <ChevronRight size={14} className="text-zinc-600" />
            </button>
          </li>
        ))}
        {listing && !listing.entries.some((e) => e.isDir) && <li className="px-3 py-2 text-zinc-500">Aucun sous-dossier.</li>}
      </ul>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      <div className="mt-4 flex justify-end gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
        <button className="btn-secondary" disabled={busy} onClick={() => go(true)}>Copier ici</button>
        <button className="btn-primary" disabled={busy} onClick={() => go(false)}>Déplacer ici</button>
      </div>
    </Modal>
  );
}

/** Création / affichage d'un lien de partage public. */
export function ShareDialog({ space, path, name, onClose }: { space: SpaceId; path: string; name: string; onClose: () => void }) {
  const [days, setDays] = useState<number | null>(7);
  const [link, setLink] = useState<ShareLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function create() {
    setError(null);
    try {
      const r = await api<{ share: ShareLink }>('POST', '/shares', { space, path, expiresInDays: days });
      setLink(r.share);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function copy() {
    if (!link) return;
    await copyText(link.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Modal title={`Partager « ${name} »`} onClose={onClose} wide>
      {!link ? (
        <div className="space-y-4">
          <p className="text-sm text-zinc-400">
            Toute personne qui a le lien pourra télécharger cet élément, sans compte Digomis — mais seulement si elle
            peut joindre le mini PC (même réseau, ou accès depuis Internet configuré).
          </p>
          <div>
            <label className="label">Expiration</label>
            <select className="input" value={days ?? 0} onChange={(e) => setDays(Number(e.target.value) || null)}>
              <option value={1}>1 jour</option>
              <option value={7}>7 jours</option>
              <option value={30}>30 jours</option>
              <option value={0}>Jamais</option>
            </select>
          </div>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={onClose}>Annuler</button>
            <button className="btn-primary" onClick={create}><Link2 size={16} /> Créer le lien</button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2">
            <input id="share-url" className="input font-mono text-xs" readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
            <button className="btn-primary shrink-0" onClick={copy}>{copied ? <Check size={16} /> : <Copy size={16} />}</button>
          </div>
          <p className="text-xs text-zinc-500">
            {link.expiresAt ? `Expire le ${new Date(link.expiresAt).toLocaleDateString('fr-FR')}.` : 'Sans expiration.'} Retrouvez et
            supprimez vos liens dans « Liens partagés ».
          </p>
        </div>
      )}
    </Modal>
  );
}
