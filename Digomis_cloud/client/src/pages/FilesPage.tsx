import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronRight, Download, FolderInput, FolderPlus, FolderUp, LayoutGrid, Link2, List, MoreVertical, Pencil, Trash2, Upload, UploadCloud, X,
} from 'lucide-react';
import clsx from 'clsx';
import type { FileEntry, FolderListing, SpaceId } from '@digomis-cloud/shared';
import { api, get } from '../lib/api';
import { download, fileToken, filesRoute, formatBytes, formatWhen, rawUrl, spaceLabel, zipUrl } from '../lib/files';
import { filesFromDrop, useUploads } from '../lib/upload';
import { useToast } from '../lib/toast';
import { FileThumb } from '../components/FileIcon';
import { MoveDialog, NameDialog, ShareDialog } from '../components/Dialogs';
import { Preview } from '../components/Preview';
import { ErrorState, Spinner } from '../components/Spinner';
import { EmptyState } from '../components/EmptyState';

type Dialog =
  | { type: 'newFolder' }
  | { type: 'rename'; entry: FileEntry }
  | { type: 'move'; entries: FileEntry[] }
  | { type: 'share'; entry: FileEntry }
  | null;

export function FilesPage() {
  const params = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const space = (params.space === 'shared' ? 'shared' : 'me') as SpaceId;
  // Chemin dans l'URL : /files/me/Photos/2024 → « /Photos/2024 »
  const path = useMemo(() => {
    const rest = location.pathname.replace(/^\/files\/(me|shared)/, '');
    return '/' + rest.split('/').filter(Boolean).map(decodeURIComponent).join('/');
  }, [location.pathname]);

  const uploads = useUploads();
  const notify = useToast();
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [lastClicked, setLastClicked] = useState<number | null>(null);
  const [view, setView] = useState<'grid' | 'list'>(() => (localStorage.getItem('digomis-cloud-view') as 'grid' | 'list') || 'grid');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      await fileToken(); // les miniatures en ont besoin
      setListing(await get<FolderListing>(`/files/${space}?path=${encodeURIComponent(path)}`));
    } catch (err) {
      setError((err as Error).message);
    }
  }, [space, path]);

  useEffect(() => {
    setListing(null);
    setSelected(new Set());
    setPreview(null);
    load();
  }, [load]);

  // Rafraîchit quand un envoi se termine dans ce dossier (ou un sous-dossier créé).
  useEffect(() => uploads.onDone((s, dir) => s === space && dir === path && load()), [uploads, space, path, load]);

  useEffect(() => localStorage.setItem('digomis-cloud-view', view), [view]);

  const entries = listing?.entries ?? [];
  const selection = entries.filter((e) => selected.has(e.path));
  const files = entries.filter((e) => !e.isDir);

  function open(e: FileEntry) {
    if (e.isDir) navigate(filesRoute(space, e.path));
    else setPreview(files.indexOf(e));
  }

  function click(e: FileEntry, i: number, ev: React.MouseEvent) {
    const next = new Set(ev.ctrlKey || ev.metaKey ? selected : []);
    if (ev.shiftKey && lastClicked !== null) {
      const [a, b] = [Math.min(lastClicked, i), Math.max(lastClicked, i)];
      entries.slice(a, b + 1).forEach((x) => next.add(x.path));
    } else if ((ev.ctrlKey || ev.metaKey) && selected.has(e.path)) next.delete(e.path);
    else next.add(e.path);
    setSelected(next);
    setLastClicked(i);
  }

  function toggle(e: FileEntry) {
    const next = new Set(selected);
    if (next.has(e.path)) next.delete(e.path);
    else next.add(e.path);
    setSelected(next);
  }

  // ── Actions ──
  async function downloadSelection(list = selection) {
    if (list.length === 1 && !list[0].isDir) await download(() => rawUrl(space, list[0].path, true));
    else await download(() => zipUrl(space, list.map((e) => e.path)));
  }

  async function remove(list = selection) {
    const what = list.length === 1 ? `« ${list[0].name} »` : `${list.length} éléments`;
    if (!confirm(`Mettre ${what} à la corbeille ?`)) return;
    try {
      await api('POST', `/files/${space}/delete`, { paths: list.map((e) => e.path) });
      notify(`${what} mis à la corbeille`);
      setSelected(new Set());
      load();
    } catch (err) {
      notify((err as Error).message);
    }
  }

  function startUpload(list: { file: File; relativePath: string }[]) {
    if (!list.length) return;
    uploads.enqueue(space, path, list);
    // Les nouveaux sous-dossiers apparaissent dès le premier fichier envoyé.
    const unsub = uploads.onDone(() => {
      load();
      unsub();
    });
  }

  // ── Glisser-déposer ──
  const onDragEnter = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    dragDepth.current++;
    setDragging(true);
  };
  const onDragLeave = () => {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (!dragDepth.current) setDragging(false);
  };
  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    startUpload(await filesFromDrop(e.dataTransfer));
  };

  const crumbs = path.split('/').filter(Boolean);
  const single = selection.length === 1 ? selection[0] : null;

  return (
    <div
      className="relative min-h-full"
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      onClick={() => setMenu(null)}
    >
      {/* Barre d'outils */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-zinc-900 bg-zinc-950/90 px-4 py-3 backdrop-blur sm:px-6">
        <nav className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-lg font-semibold">
          <Link to={filesRoute(space, '/')} className="hover:underline">{spaceLabel(space)}</Link>
          {crumbs.map((c, i) => (
            <span key={i} className="flex min-w-0 items-center gap-1">
              <ChevronRight size={18} className="shrink-0 text-zinc-600" />
              <Link to={filesRoute(space, '/' + crumbs.slice(0, i + 1).join('/'))} className="truncate hover:underline">{c}</Link>
            </span>
          ))}
        </nav>

        {selection.length > 0 ? (
          <div className="flex items-center gap-1">
            <span className="mr-2 text-sm text-zinc-400">{selection.length} sélectionné{selection.length > 1 ? 's' : ''}</span>
            <ToolButton icon={Download} label="Télécharger" onClick={() => downloadSelection()} />
            {single && <ToolButton icon={Pencil} label="Renommer" onClick={() => setDialog({ type: 'rename', entry: single })} />}
            <ToolButton icon={FolderInput} label="Déplacer / copier" onClick={() => setDialog({ type: 'move', entries: selection })} />
            {single && <ToolButton icon={Link2} label="Partager" onClick={() => setDialog({ type: 'share', entry: single })} />}
            <ToolButton icon={Trash2} label="Supprimer" onClick={() => remove()} danger />
            <ToolButton icon={X} label="Désélectionner" onClick={() => setSelected(new Set())} />
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <button className="btn-secondary" onClick={() => setDialog({ type: 'newFolder' })}><FolderPlus size={16} /> <span className="hidden sm:inline">Nouveau dossier</span></button>
            <button className="btn-primary" onClick={() => fileInput.current?.click()}><Upload size={16} /> <span className="hidden sm:inline">Importer</span></button>
            <ToolButton icon={FolderUp} label="Importer un dossier" onClick={() => folderInput.current?.click()} />
            <ToolButton icon={view === 'grid' ? List : LayoutGrid} label={view === 'grid' ? 'Affichage liste' : 'Affichage grille'} onClick={() => setView(view === 'grid' ? 'list' : 'grid')} />
          </div>
        )}
        <input ref={fileInput} type="file" multiple hidden onChange={(e) => {
          startUpload([...(e.target.files ?? [])].map((file) => ({ file, relativePath: file.name })));
          e.target.value = '';
        }} />
        <input ref={folderInput} type="file" hidden {...{ webkitdirectory: '' }} onChange={(e) => {
          startUpload([...(e.target.files ?? [])].map((file) => ({ file, relativePath: file.webkitRelativePath || file.name })));
          e.target.value = '';
        }} />
      </div>

      {/* Contenu */}
      <div className="px-4 py-4 sm:px-6" onClick={(e) => e.target === e.currentTarget && setSelected(new Set())}>
        {error ? <ErrorState message={error} onRetry={load} />
          : !listing ? <Spinner />
            : entries.length === 0 ? (
              <EmptyState icon={UploadCloud} title="Dossier vide">
                Glissez des fichiers ou des dossiers ici, ou utilisez « Importer ».
              </EmptyState>
            ) : view === 'grid' ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8">
                {entries.map((e, i) => (
                  <div
                    key={e.path}
                    onClick={(ev) => { ev.stopPropagation(); click(e, i, ev); }}
                    onDoubleClick={() => open(e)}
                    onContextMenu={(ev) => { ev.preventDefault(); if (!selected.has(e.path)) setSelected(new Set([e.path])); setMenu({ x: ev.clientX, y: ev.clientY }); }}
                    className={clsx('group relative cursor-default select-none rounded-xl p-2 transition', selected.has(e.path) ? 'bg-brand-500/15 ring-1 ring-brand-500' : 'hover:bg-white/5')}
                  >
                    <Checkbox checked={selected.has(e.path)} onChange={() => toggle(e)} className="absolute left-3 top-3 z-[1] opacity-0 group-hover:opacity-100" />
                    <FileThumb space={space} path={e.path} name={e.name} kind={e.kind} className="aspect-square w-full overflow-hidden rounded-lg bg-zinc-900" />
                    <p className="mt-2 truncate text-center text-sm" title={e.name}>{e.name}</p>
                    <p className="text-center text-xs text-zinc-500">{e.isDir ? formatWhen(e.modifiedAt) : formatBytes(e.size)}</p>
                  </div>
                ))}
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wider text-zinc-500">
                  <tr className="border-b border-zinc-900">
                    <th className="w-8 pb-2" />
                    <th className="pb-2 font-medium">Nom</th>
                    <th className="hidden w-40 pb-2 font-medium md:table-cell">Modifié</th>
                    <th className="w-24 pb-2 text-right font-medium">Taille</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e, i) => (
                    <tr
                      key={e.path}
                      onClick={(ev) => click(e, i, ev)}
                      onDoubleClick={() => open(e)}
                      onContextMenu={(ev) => { ev.preventDefault(); if (!selected.has(e.path)) setSelected(new Set([e.path])); setMenu({ x: ev.clientX, y: ev.clientY }); }}
                      className={clsx('group cursor-default select-none border-b border-zinc-900/60', selected.has(e.path) ? 'bg-brand-500/10' : 'hover:bg-white/5')}
                    >
                      <td className="py-2"><Checkbox checked={selected.has(e.path)} onChange={() => toggle(e)} /></td>
                      <td className="py-2">
                        <span className="flex items-center gap-3">
                          <FileThumb space={space} path={e.path} name={e.name} kind={e.kind} className="h-8 w-8 shrink-0 overflow-hidden rounded" iconClassName="h-6 w-6" />
                          <span className="truncate">{e.name}</span>
                        </span>
                      </td>
                      <td className="hidden py-2 text-zinc-400 md:table-cell">{formatWhen(e.modifiedAt)}</td>
                      <td className="py-2 text-right tabular-nums text-zinc-400">{e.isDir ? '—' : formatBytes(e.size)}</td>
                      <td className="py-2 text-right">
                        <button className="rounded p-1 text-zinc-500 opacity-0 hover:text-white group-hover:opacity-100" aria-label="Actions"
                          onClick={(ev) => { ev.stopPropagation(); setSelected(new Set([e.path])); setMenu({ x: ev.clientX, y: ev.clientY }); }}>
                          <MoreVertical size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
      </div>

      {/* Menu contextuel */}
      {menu && selection.length > 0 && (
        <div className="fixed z-40 w-56 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 py-1 shadow-2xl" style={{ left: Math.min(menu.x, innerWidth - 240), top: Math.min(menu.y, innerHeight - 260) }}>
          {single && <MenuItem label={single.isDir ? 'Ouvrir' : 'Aperçu'} onClick={() => open(single)} />}
          <MenuItem label="Télécharger" onClick={() => downloadSelection()} />
          {single && <MenuItem label="Renommer" onClick={() => setDialog({ type: 'rename', entry: single })} />}
          <MenuItem label="Déplacer / copier…" onClick={() => setDialog({ type: 'move', entries: selection })} />
          {single && <MenuItem label="Partager un lien…" onClick={() => setDialog({ type: 'share', entry: single })} />}
          <MenuItem label="Mettre à la corbeille" danger onClick={() => remove()} />
        </div>
      )}

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-brand-500/10 ring-4 ring-inset ring-brand-500/60">
          <div className="rounded-2xl bg-zinc-900 px-8 py-6 text-center shadow-2xl">
            <UploadCloud size={40} className="mx-auto text-brand-400" />
            <p className="mt-3 font-semibold">Déposer pour envoyer dans « {crumbs.at(-1) ?? spaceLabel(space)} »</p>
          </div>
        </div>
      )}

      {dialog?.type === 'newFolder' && (
        <NameDialog title="Nouveau dossier" submitLabel="Créer" onClose={() => setDialog(null)}
          onSubmit={async (name) => { await api('POST', `/files/${space}/folder`, { path, name }); load(); }} />
      )}
      {dialog?.type === 'rename' && (
        <NameDialog title="Renommer" initial={dialog.entry.name} submitLabel="Renommer" onClose={() => setDialog(null)}
          onSubmit={async (name) => { await api('PATCH', `/files/${space}/rename`, { path: dialog.entry.path, name }); setSelected(new Set()); load(); }} />
      )}
      {dialog?.type === 'move' && (
        <MoveDialog count={dialog.entries.length} initialSpace={space} onClose={() => setDialog(null)}
          onSubmit={async (destSpace, destPath, copy) => {
            await api('POST', '/files/transfer', { items: dialog.entries.map((e) => ({ space, path: e.path })), destSpace, destPath, copy });
            notify(copy ? 'Copie terminée' : 'Déplacement terminé');
            setSelected(new Set());
            load();
          }} />
      )}
      {dialog?.type === 'share' && <ShareDialog space={space} path={dialog.entry.path} name={dialog.entry.name} onClose={() => setDialog(null)} />}
      {preview !== null && files[preview] && <Preview space={space} entries={files} index={preview} onIndex={setPreview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function ToolButton({ icon: Icon, label, onClick, danger }: { icon: typeof Download; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} title={label} aria-label={label}
      className={clsx('flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-white/10', danger ? 'text-red-400' : 'text-zinc-300')}>
      <Icon size={18} />
    </button>
  );
}

function MenuItem({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={clsx('block w-full px-4 py-2 text-left text-sm hover:bg-zinc-800', danger ? 'text-red-400' : 'text-zinc-200')}>{label}</button>
  );
}

function Checkbox({ checked, onChange, className }: { checked: boolean; onChange: () => void; className?: string }) {
  return (
    <input type="checkbox" checked={checked} onChange={onChange} onClick={(e) => e.stopPropagation()}
      className={clsx('h-4 w-4 cursor-pointer accent-brand-500', checked && 'opacity-100', className)} />
  );
}
