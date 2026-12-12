import { useState, type FormEvent } from 'react';
import { Search, X } from 'lucide-react';
import type { TmdbSearchResult } from '@digomis-videoclub/shared';
import { api, imageUrl } from '../lib/api';

interface Props {
  type: 'movie' | 'series';
  itemId: string;
  initialQuery: string;
  initialYear: number | null;
  onClose: () => void;
  onMatched: () => void;
}

/** Corriger l'identification TMDB d'un film ou d'une série (admin). */
export function MatchModal({ type, itemId, initialQuery, initialYear, onClose, onMatched }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [year, setYear] = useState(initialYear ? String(initialYear) : '');
  const [results, setResults] = useState<TmdbSearchResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ type, query });
      if (year) params.set('year', year);
      const r = await api<{ results: TmdbSearchResult[] }>('GET', `/admin/tmdb/search?${params}`);
      setResults(r.results);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function choose(tmdbId: number) {
    setBusy(true);
    setError(null);
    try {
      await api('POST', `/admin/${type === 'movie' ? 'movies' : 'series'}/${itemId}/match`, { tmdbId });
      onMatched();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-[5vh] sm:pt-[10vh] backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-2xl bg-zinc-900 p-4 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Corriger l’identification</h2>
          <button className="btn-ghost" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>
        <form onSubmit={search} className="mt-4 flex gap-2">
          <input className="input min-w-0 flex-1" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Titre" autoFocus />
          <input className="input w-20 shrink-0 sm:w-24" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="Année" />
          <button className="btn-primary" disabled={busy || !query.trim()}><Search size={16} /></button>
        </form>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <div className="mt-4 max-h-[50vh] space-y-2 overflow-y-auto">
          {results?.length === 0 && <p className="py-6 text-center text-zinc-400">Aucun résultat sur TMDB.</p>}
          {results?.map((r) => (
            <button
              key={r.id}
              disabled={busy}
              onClick={() => choose(r.id)}
              className="flex w-full gap-3 rounded-xl p-2 text-left transition hover:bg-zinc-800 disabled:opacity-50"
            >
              <div className="h-24 w-16 shrink-0 overflow-hidden rounded-md bg-zinc-800">
                {r.posterPath && <img src={imageUrl(r.posterPath, 'w185')!} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0">
                <p className="font-medium">{r.title} {r.year && <span className="text-zinc-500">({r.year})</span>}</p>
                <p className="mt-1 line-clamp-3 text-sm text-zinc-400">{r.overview || 'Pas de résumé.'}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
