// Recherche, corbeille et liens partagés.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Copy, Link2, RotateCcw, Search, SearchX, Trash2 } from 'lucide-react';
import type { SearchHit, ShareLink, TrashItem } from '@digomis-cloud/shared';
import { api } from '../lib/api';
import { useApi, useDebounced } from '../lib/hooks';
import { useToast } from '../lib/toast';
import { copyText, fileToken, filesRoute, formatBytes, formatWhen, spaceLabel } from '../lib/files';
import { FileThumb, KindIcon } from '../components/FileIcon';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';
import { Page } from '../components/Layout';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const debounced = useDebounced(q.trim());
  const [ready, setReady] = useState(false);
  useEffect(() => { fileToken().then(() => setReady(true)); }, []);
  useEffect(() => setQ(params.get('q') ?? ''), [params]);
  useEffect(() => {
    if (debounced !== (params.get('q') ?? '')) setParams(debounced ? { q: debounced } : {}, { replace: true });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, loading } = useApi<{ hits: SearchHit[] }>(debounced && ready ? `/search?q=${encodeURIComponent(debounced)}` : null);

  return (
    <Page>
      <label className="relative block max-w-2xl">
        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input autoFocus className="input rounded-full py-3 pl-12 text-lg" placeholder="Nom de fichier ou de dossier…" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="mt-6">
        {loading && <Spinner />}
        {data && !loading && data.hits.length === 0 && <EmptyState icon={SearchX} title={`Aucun résultat pour « ${debounced} »`} />}
        {data && !loading && data.hits.length > 0 && (
          <ul className="divide-y divide-zinc-900">
            {data.hits.map((h) => {
              const folder = h.isDir ? h.path : h.path.split('/').slice(0, -1).join('/') || '/';
              return (
                <li key={`${h.space}${h.path}`}>
                  <Link to={filesRoute(h.space, folder)} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-white/5">
                    <FileThumb space={h.space} path={h.path} name={h.name} kind={h.kind} className="h-10 w-10 shrink-0 overflow-hidden rounded" iconClassName="h-7 w-7" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{h.name}</p>
                      <p className="truncate text-xs text-zinc-500">{spaceLabel(h.space)}{folder === '/' ? '' : folder}</p>
                    </div>
                    <span className="text-xs text-zinc-500">{h.isDir ? 'Dossier' : formatBytes(h.size)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Page>
  );
}

export function TrashPage() {
  const notify = useToast();
  const { data, error, loading, reload } = useApi<{ items: TrashItem[] }>('/trash');

  async function restore(item: TrashItem) {
    await api('POST', `/trash/${item.id}/restore`);
    notify(`« ${item.name} » restauré dans ${spaceLabel(item.space)}`);
    reload();
  }
  async function destroy(ids?: string[]) {
    const what = ids ? 'cet élément' : 'toute la corbeille';
    if (!confirm(`Supprimer définitivement ${what} ? Cette action est irréversible.`)) return;
    await api('POST', '/trash/delete', ids ? { ids } : {});
    reload();
  }

  return (
    <Page>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Corbeille</h1>
          <p className="mt-1 text-sm text-zinc-400">Les éléments sont supprimés définitivement après 30 jours.</p>
        </div>
        {data && data.items.length > 0 && <button className="btn-secondary text-red-400" onClick={() => destroy()}><Trash2 size={16} /> Vider la corbeille</button>}
      </div>
      {error ? <ErrorState message={error} onRetry={reload} />
        : loading && !data ? <Spinner />
          : !data?.items.length ? <EmptyState icon={Trash2} title="La corbeille est vide" />
            : (
              <ul className="divide-y divide-zinc-900">
                {data.items.map((it) => (
                  <li key={it.id} className="flex items-center gap-2 py-2.5 sm:gap-3">
                    <KindIcon kind={it.isDir ? 'folder' : 'other'} className="h-7 w-7 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{it.name}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {spaceLabel(it.space)}{it.originalPath} · {formatBytes(it.size)} · supprimé {formatWhen(it.deletedAt).toLowerCase()}
                      </p>
                    </div>
                    <button className="btn-ghost min-h-11 text-sm sm:min-h-0" aria-label={`Restaurer ${it.name}`} onClick={() => restore(it)}><RotateCcw size={18} /> <span className="hidden sm:inline">Restaurer</span></button>
                    <button className="btn-ghost p-2 text-red-400 touch:h-11 touch:w-11" onClick={() => destroy([it.id])} aria-label="Supprimer définitivement"><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
    </Page>
  );
}

export function SharesPage() {
  const { data, error, loading, reload } = useApi<{ shares: ShareLink[] }>('/shares');
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(s: ShareLink) {
    await copyText(s.url);
    setCopied(s.id);
    setTimeout(() => setCopied(null), 2000);
  }
  async function revoke(s: ShareLink) {
    if (!confirm(`Supprimer le lien vers « ${s.name} » ? Il ne fonctionnera plus.`)) return;
    await api('DELETE', `/shares/${s.id}`);
    reload();
  }

  return (
    <Page>
      <h1 className="text-2xl font-bold">Liens partagés</h1>
      <p className="mb-6 mt-1 text-sm text-zinc-400">Liens publics que vous avez créés (menu d’un fichier → « Partager un lien »).</p>
      {error ? <ErrorState message={error} onRetry={reload} />
        : loading && !data ? <Spinner />
          : !data?.shares.length ? <EmptyState icon={Link2} title="Aucun lien partagé" />
            : (
              <ul className="divide-y divide-zinc-900">
                {data.shares.map((s) => {
                  const expired = s.expiresAt && new Date(s.expiresAt) < new Date();
                  return (
                    <li key={s.id} className="flex items-center gap-2 py-2.5 sm:gap-3">
                      <KindIcon kind={s.isDir ? 'folder' : 'other'} className="h-7 w-7 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{s.name}</p>
                        <p className="truncate text-xs text-zinc-500">
                          {spaceLabel(s.space)}{s.path} · {s.downloads} téléchargement{s.downloads > 1 ? 's' : ''} ·{' '}
                          {expired ? <span className="text-red-400">expiré</span> : s.expiresAt ? `expire le ${new Date(s.expiresAt).toLocaleDateString('fr-FR')}` : 'sans expiration'}
                        </p>
                      </div>
                      <button className="btn-ghost min-h-11 text-sm sm:min-h-0" aria-label="Copier le lien" onClick={() => copy(s)}>{copied === s.id ? <Check size={16} /> : <Copy size={16} />} <span className="hidden sm:inline">Copier</span></button>
                      <button className="btn-ghost p-2 text-red-400 touch:h-11 touch:w-11" onClick={() => revoke(s)} aria-label="Supprimer le lien"><Trash2 size={16} /></button>
                    </li>
                  );
                })}
              </ul>
            )}
    </Page>
  );
}
