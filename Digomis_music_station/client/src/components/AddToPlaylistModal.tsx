import { useState, type FormEvent } from 'react';
import { ListMusic, Plus, X } from 'lucide-react';
import type { Track } from '@digomis-music/shared';
import { usePlaylists } from '../lib/playlists';
import { useToast } from '../lib/toast';
import { PlaylistCover } from './Cover';

export function AddToPlaylistModal({ tracks, onClose }: { tracks: Track[]; onClose: () => void }) {
  const { playlists, create, addTracks } = usePlaylists();
  const notify = useToast();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ids = tracks.map((t) => t.id);
  const what = tracks.length === 1 ? `« ${tracks[0].title} »` : `${tracks.length} titres`;

  async function add(id: string, label: string) {
    try {
      await addTracks(id, ids);
      notify(`${what} ajouté${tracks.length > 1 ? 's' : ''} à ${label}`);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await create(name.trim(), ids);
      notify(`Playlist « ${name.trim()} » créée`);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-[12vh] backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-md bg-zinc-900 p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="min-w-0 truncate font-semibold">Ajouter {what} à une playlist</h2>
          <button className="btn-ghost p-1.5" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>
        <form onSubmit={onCreate} className="mt-4 flex gap-2">
          <input className="input flex-1" autoFocus placeholder="Nouvelle playlist…" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn-primary px-3" disabled={!name.trim()} aria-label="Créer"><Plus size={18} /></button>
        </form>
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        <ul className="mt-4 max-h-[45dvh] space-y-1 overflow-y-auto">
          {playlists.length === 0 && (
            <li className="flex items-center gap-2 px-2 py-4 text-sm text-zinc-500"><ListMusic size={16} /> Aucune playlist pour l’instant.</li>
          )}
          {playlists.map((p) => (
            <li key={p.id}>
              <button onClick={() => add(p.id, `« ${p.name} »`)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-zinc-800">
                <PlaylistCover albumIds={p.coverAlbumIds} className="h-10 w-10 shrink-0 rounded" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <span className="text-xs text-zinc-500">{p.trackCount} titre{p.trackCount > 1 ? 's' : ''}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
