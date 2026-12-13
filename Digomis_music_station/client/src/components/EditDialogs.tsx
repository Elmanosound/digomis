// Corriger un titre, un album (et sa pochette) ou un artiste (admins).
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ImageUp, RotateCcw } from 'lucide-react';
import type { AlbumDetail, Track, TrackInfo, TrackInfoDetail } from '@digomis-music/shared';
import { api, coverChanged, get } from '../lib/api';
import { toCover } from '../lib/image';
import { usePlayer } from '../lib/player';
import { Cover } from './Cover';
import { Modal, ModalActions } from './Modal';
import { Spinner } from './Spinner';

function Field({ label, value, onChange, type = 'text' }: {
  label: string; value: string; onChange: (v: string) => void; type?: 'text' | 'number';
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" type={type} inputMode={type === 'number' ? 'numeric' : undefined} min={0} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

const toText = (n: number | null) => (n === null ? '' : String(n));
const toNumber = (s: string) => (s.trim() === '' ? null : Number(s));

function useSaving() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function EditForm({ title, note, busy, error, onClose, onSubmit, children }: {
  title: string; note: string; busy: boolean; error: string | null; onClose: () => void; onSubmit: () => void; children: ReactNode;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>
        <div className="space-y-4">{children}</div>
        <p className="mt-4 text-sm text-zinc-400">{note}</p>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <ModalActions onClose={onClose}>
          <button className="btn-primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        </ModalActions>
      </form>
    </Modal>
  );
}

export function EditTrackDialog({ track, onClose, onDone }: { track: Track; onClose: () => void; onDone: (t: Track) => void }) {
  const player = usePlayer();
  const { busy, error, run } = useSaving();
  const [info, setInfo] = useState<TrackInfoDetail | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    get<TrackInfoDetail>(`/admin/tracks/${track.id}`).then(setInfo, (e: Error) => setFailure(e.message));
  }, [track.id]);

  if (!info) return <Modal title="Modifier le titre" onClose={onClose}>{failure ? <p className="text-sm text-red-400">{failure}</p> : <Spinner />}</Modal>;

  const set = (patch: Partial<TrackInfo>) => setInfo({ ...info, ...patch });
  const finish = ({ track: fresh }: { track: Track }) => {
    player.patchTrack(fresh.id, fresh);
    onDone(fresh);
  };
  const save = () => run(async () => {
    const { fileName: _f, edited: _e, ...body } = info;
    finish(await api('PATCH', `/admin/tracks/${track.id}`, body));
  });
  const reset = () => run(async () => finish(await api('POST', `/admin/tracks/${track.id}/reset`)));

  return (
    <EditForm title="Modifier le titre" busy={busy} error={error} onClose={onClose} onSubmit={save}
      note="Le fichier lui-même n’est pas modifié. Changer l’album range ce seul titre ailleurs.">
      <Field label="Titre" value={info.title} onChange={(title) => set({ title })} />
      <Field label="Artiste" value={info.artist} onChange={(artist) => set({ artist })} />
      <Field label="Album" value={info.album} onChange={(album) => set({ album })} />
      <Field label="Artiste de l’album" value={info.albumArtist} onChange={(albumArtist) => set({ albumArtist })} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="N° de piste" type="number" value={toText(info.trackNumber)} onChange={(v) => set({ trackNumber: toNumber(v) })} />
        <Field label="N° de disque" type="number" value={toText(info.discNumber)} onChange={(v) => set({ discNumber: toNumber(v) })} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span className="min-w-0 break-all">{info.fileName}</span>
        {info.edited && <button type="button" className="btn-ghost text-xs" disabled={busy} onClick={reset}><RotateCcw size={14} /> Reprendre les infos du fichier</button>}
      </div>
    </EditForm>
  );
}

export function EditAlbumDialog({ album, onClose, onDone }: {
  album: AlbumDetail; onClose: () => void; onDone: (r: { albumId: string; merged: boolean }) => void;
}) {
  const player = usePlayer();
  const { busy, error, run } = useSaving();
  const [title, setTitle] = useState(album.title);
  const [artist, setArtist] = useState(album.artistName);
  const [year, setYear] = useState(toText(album.year));
  const [genre, setGenre] = useState(album.genre ?? '');
  const [cover, setCover] = useState<{ blob: Blob; url: string } | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  useEffect(() => () => { if (cover) URL.revokeObjectURL(cover.url); }, [cover]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setCoverError(null);
    try {
      const blob = await toCover(file);
      setCover({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      setCoverError((err as Error).message);
    }
  }

  const save = () => run(async () => {
    const result = await api<{ albumId: string; merged: boolean }>('PATCH', `/admin/albums/${album.id}`, { title, artist, year: toNumber(year), genre });
    if (cover) {
      await api('PUT', `/admin/albums/${result.albumId}/cover`, cover.blob);
      coverChanged(result.albumId);
    }
    const fresh = await get<AlbumDetail>(`/albums/${result.albumId}`);
    for (const t of fresh.tracks) player.patchTrack(t.id, t);
    onDone(result);
  });

  return (
    <EditForm title="Modifier l’album" busy={busy} error={error ?? coverError} onClose={onClose} onSubmit={save}
      note="Les fichiers ne sont pas modifiés. Avec le titre et l’artiste d’un album existant, les deux sont réunis.">
      <div className="flex items-center gap-4">
        {cover
          ? <img src={cover.url} alt="" className="h-24 w-24 shrink-0 rounded-lg object-cover" />
          : <Cover albumId={album.id} hasCover={album.hasCover} className="h-24 w-24 shrink-0 rounded-lg" />}
        <label className="btn-secondary cursor-pointer text-sm focus-within:ring-2 focus-within:ring-brand-400">
          <ImageUp size={16} /> Changer la pochette
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      <Field label="Titre" value={title} onChange={setTitle} />
      <Field label="Artiste de l’album" value={artist} onChange={setArtist} />
      <div className="grid grid-cols-[6rem_1fr] gap-3">
        <Field label="Année" type="number" value={year} onChange={setYear} />
        <Field label="Genre" value={genre} onChange={setGenre} />
      </div>
    </EditForm>
  );
}

export function EditArtistDialog({ artist, onClose, onDone }: {
  artist: { id: string; name: string }; onClose: () => void; onDone: (r: { artistId: string; merged: boolean }) => void;
}) {
  const player = usePlayer();
  const { busy, error, run } = useSaving();
  const [name, setName] = useState(artist.name);
  const save = () => run(async () => {
    const result = await api<{ artistId: string; merged: boolean }>('PATCH', `/admin/artists/${artist.id}`, { name });
    for (const t of player.queue) if (t.artistId === artist.id) player.patchTrack(t.id, { artistId: result.artistId, artistName: name.trim() });
    onDone(result);
  });
  return (
    <EditForm title="Modifier l’artiste" busy={busy} error={error} onClose={onClose} onSubmit={save}
      note="Le nom change sur tous ses albums et ses titres. Avec le nom d’un artiste existant, les deux sont réunis.">
      <Field label="Nom" value={name} onChange={setName} />
    </EditForm>
  );
}
