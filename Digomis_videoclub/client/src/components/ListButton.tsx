import { useEffect, useState } from 'react';
import { BookmarkCheck, BookmarkPlus } from 'lucide-react';
import { api } from '../lib/api';

/** Ajouter à « Ma liste », ou en retirer. */
export function ListButton({ kind, id, inList }: { kind: 'movie' | 'series'; id: string; inList: boolean }) {
  const [listed, setListed] = useState(inList);
  const [busy, setBusy] = useState(false);
  useEffect(() => setListed(inList), [id, inList]);

  async function toggle() {
    setBusy(true);
    setListed(!listed);
    try {
      await api('PUT', `/list/${kind}/${id}`, { listed: !listed });
    } catch {
      setListed(listed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className="btn-secondary flex-1 whitespace-nowrap sm:flex-none" aria-pressed={listed} disabled={busy} onClick={toggle}>
      {listed ? <><BookmarkCheck size={18} className="text-brand-400" /> Dans ma liste</> : <><BookmarkPlus size={18} /> Ma liste</>}
    </button>
  );
}
