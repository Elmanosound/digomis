import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { Modal, ModalActions } from './Modal';

/** Change le titre (et l'année, ou la description) dans le Videoclub ; le fichier n'est pas renommé. */
export function RenameDialog({ url, title: initialTitle, year, overview, onClose, onDone }: {
  url: string;
  title: string;
  /** Présent : année modifiable. */
  year?: number | null;
  /** Présent : description modifiable. */
  overview?: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [yearText, setYearText] = useState(year ? String(year) : '');
  const [text, setText] = useState(overview ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('PATCH', url, {
        title: title.trim(),
        ...(year !== undefined ? { year: yearText ? Number(yearText) : null } : {}),
        ...(overview !== undefined ? { overview: text.trim() || null } : {}),
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Renommer" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="rename-title">Titre</label>
          <input id="rename-title" className="input" autoFocus required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        {year !== undefined && (
          <div>
            <label className="label" htmlFor="rename-year">Année</label>
            <input id="rename-year" className="input w-28" inputMode="numeric" value={yearText} onChange={(e) => setYearText(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          </div>
        )}
        {overview !== undefined && (
          <div>
            <label className="label" htmlFor="rename-overview">Description</label>
            <textarea id="rename-overview" className="input" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
        <ModalActions onClose={onClose}>
          <button className="btn-primary" disabled={busy || !title.trim()}>Enregistrer</button>
        </ModalActions>
      </form>
    </Modal>
  );
}
