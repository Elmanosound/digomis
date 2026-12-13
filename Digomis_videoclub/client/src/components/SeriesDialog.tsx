import { useEffect, useState, type FormEvent } from 'react';
import { ListOrdered } from 'lucide-react';
import type { FileRef, Paginated, SeriesPreview, SeriesSummary } from '@digomis-videoclub/shared';
import { api } from '../lib/api';
import { useApi, useDebounced } from '../lib/hooks';
import { useSession } from '../lib/auth';
import { Choice, Modal, ModalActions } from './Modal';
import { Spinner } from './Spinner';

interface Row extends FileRef {
  fileName: string;
  season: string;
  episode: string;
}

const toNumber = (s: string) => (/^\d{1,4}$/.test(s.trim()) ? parseInt(s, 10) : null);

/** Regroupe des fichiers en série : nouvelle ou existante, avec saison et épisode de chacun. */
export function SeriesDialog({ files, series, onClose, onDone }: {
  files: FileRef[];
  /** Série proposée d'office (renumérotation). */
  series?: { id: string; title: string };
  onClose: () => void;
  onDone: (seriesId: string) => void;
}) {
  const { config } = useSession();
  const [mode, setMode] = useState<'new' | 'existing'>(series ? 'existing' : 'new');
  const [target, setTarget] = useState<{ id: string; title: string } | null>(series ?? null);
  const [title, setTitle] = useState('');
  const [lookup, setLookup] = useState(true);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useDebounced(search.trim());
  const picking = mode === 'existing' && !target;
  const found = useApi<Paginated<SeriesSummary>>(picking ? `/series?sort=title&pageSize=30${q ? `&search=${encodeURIComponent(q)}` : ''}` : null);

  // Numéros proposés ; relus quand on change de série (numéros déjà pris).
  const seriesId = mode === 'existing' ? target?.id : undefined;
  useEffect(() => {
    if (mode === 'existing' && !seriesId) return;
    let cancelled = false;
    setError(null);
    api<SeriesPreview>('POST', '/admin/organize/preview', { items: files, seriesId })
      .then((p) => {
        if (cancelled) return;
        setRows(p.items.map((i) => ({ ...i, season: String(i.season), episode: String(i.episode) })));
        setTitle((t) => t || p.title);
      })
      .catch((e) => !cancelled && setError((e as Error).message));
    return () => {
      cancelled = true;
    };
  }, [files, mode, seriesId]);

  const edit = (i: number, patch: Partial<Row>) => setRows((l) => l!.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const counts = new Map<string, number>();
  for (const r of rows ?? []) counts.set(`${toNumber(r.season)}x${toNumber(r.episode)}`, (counts.get(`${toNumber(r.season)}x${toNumber(r.episode)}`) ?? 0) + 1);
  const isBad = (r: Row) => toNumber(r.season) === null || toNumber(r.episode) === null || counts.get(`${toNumber(r.season)}x${toNumber(r.episode)}`)! > 1;
  const ready = rows && !rows.some(isBad) && (mode === 'new' ? title.trim() : target);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const items = rows.map((r) => ({ kind: r.kind, id: r.id, season: toNumber(r.season)!, episode: toNumber(r.episode)! }));
      const r = await api<{ seriesId: string }>('POST', '/admin/organize/series', mode === 'new' ? { title: title.trim(), lookup, items } : { seriesId: target!.id, items });
      onDone(r.seriesId);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const n = files.length;
  return (
    <Modal title={series ? 'Déplacer ou renuméroter' : `Ranger ${n > 1 ? `${n} fichiers` : 'ce fichier'} dans une série`} onClose={onClose} wide>
      <form onSubmit={submit}>
        <Choice value={mode} onChange={setMode} options={[{ value: 'new', label: 'Nouvelle série' }, { value: 'existing', label: 'Série existante' }]} />

        {mode === 'new' && (
          <>
            <label className="label" htmlFor="series-title">Titre de la série</label>
            <input id="series-title" className="input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
            {config.tmdbEnabled && (
              <label className="mt-3 flex items-start gap-3 text-sm text-zinc-300">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-500" checked={lookup} onChange={(e) => setLookup(e.target.checked)} />
                <span>Chercher l’affiche et les résumés sur TMDB <span className="text-zinc-500">(à décocher pour des vidéos personnelles)</span></span>
              </label>
            )}
          </>
        )}

        {mode === 'existing' && target && (
          <p className="flex items-center justify-between gap-3 rounded-lg bg-zinc-800/60 px-3 py-2">
            <span className="min-w-0 truncate font-medium">{target.title}</span>
            <button type="button" className="btn-ghost -my-1 shrink-0 text-sm" onClick={() => setTarget(null)}>Changer</button>
          </p>
        )}
        {picking && (
          <>
            <input className="input" placeholder="Chercher une série…" aria-label="Chercher une série" value={search} onChange={(e) => setSearch(e.target.value)} />
            <ul className="mt-2 max-h-[45dvh] overflow-y-auto rounded-lg border border-zinc-800">
              {found.data?.items.map((s) => (
                <li key={s.id}>
                  <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-zinc-800" onClick={() => setTarget(s)}>
                    <span className="min-w-0 truncate">{s.title}</span>
                    <span className="shrink-0 text-xs text-zinc-500">{s.episodeCount} ép.</span>
                  </button>
                </li>
              ))}
              {found.data?.items.length === 0 && <li className="px-3 py-3 text-sm text-zinc-500">Aucune série trouvée.</li>}
            </ul>
          </>
        )}

        {!picking && (rows ? (
          <>
            <div className="mb-2 mt-5 flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-zinc-300">Saison et épisode de chaque fichier</p>
              {rows.length > 1 && (
                <button type="button" className="btn-ghost -my-1 shrink-0 py-1 text-xs" title="Même saison que le premier fichier, épisodes à la suite"
                  onClick={() => setRows((l) => {
                    const start = toNumber(l![0].episode) ?? 1;
                    return l!.map((r, i) => ({ ...r, season: l![0].season, episode: String(start + i) }));
                  })}>
                  <ListOrdered size={14} /> À la suite
                </button>
              )}
            </div>
            <ul className="max-h-[40dvh] space-y-1 overflow-y-auto">
              {rows.map((r, i) => (
                <li key={r.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 break-words text-sm text-zinc-300">{r.fileName}</span>
                  {(['season', 'episode'] as const).map((k) => (
                    <label key={k} className="flex shrink-0 items-center gap-1 text-xs text-zinc-500">
                      {k === 'season' ? 'S' : 'E'}
                      <input inputMode="numeric" aria-label={`${k === 'season' ? 'Saison' : 'Épisode'} de ${r.fileName}`} aria-invalid={isBad(r)} value={r[k]}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => edit(i, { [k]: e.target.value.replace(/\D/g, '').slice(0, k === 'season' ? 3 : 4) })}
                        className={`input w-14 px-2 py-1.5 text-center text-sm ${isBad(r) ? 'border-red-500' : ''}`} />
                    </label>
                  ))}
                </li>
              ))}
            </ul>
            {rows.some(isBad) && <p className="mt-2 text-sm text-red-400">Chaque fichier doit avoir un numéro différent.</p>}
            <p className="mt-2 text-xs text-zinc-500">Saison 0 = épisodes spéciaux. Les fichiers ne sont ni déplacés ni renommés sur le disque.</p>
          </>
        ) : !error && <Spinner />)}

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <ModalActions onClose={onClose}>
          <button className="btn-primary" disabled={!ready || busy}>{busy ? 'Rangement…' : 'Ranger'}</button>
        </ModalActions>
      </form>
    </Modal>
  );
}
