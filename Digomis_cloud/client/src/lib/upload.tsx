// File d'envoi : chaque fichier part dans sa propre requête (PUT, corps brut),
// 3 à la fois, avec progression. Un dossier glissé conserve son arborescence.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { SpaceId } from '@digomis-cloud/shared';
import { getAccessToken, refreshSession } from './api';

export interface UploadItem {
  id: number;
  name: string;
  relativePath: string;
  size: number;
  loaded: number;
  status: 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';
  error?: string;
  space: SpaceId;
  dir: string;
}

interface Job extends UploadItem {
  file: File;
  xhr?: XMLHttpRequest;
}

interface UploadApi {
  items: UploadItem[];
  /** fichiers + chemin relatif (pour les dossiers), envoyés dans space:dir */
  enqueue: (space: SpaceId, dir: string, files: { file: File; relativePath: string }[]) => void;
  cancel: (id: number) => void;
  clearFinished: () => void;
  /** Abonnement : appelé à chaque fichier terminé (pour rafraîchir la liste). */
  onDone: (cb: (space: SpaceId, dir: string) => void) => () => void;
}

const Ctx = createContext<UploadApi | null>(null);
const CONCURRENCY = 3;
let nextId = 1;

function send(job: Job, retry = true): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    job.xhr = xhr;
    const params = new URLSearchParams({ path: job.dir, name: job.relativePath, conflict: 'rename' });
    xhr.open('PUT', `/api/v1/files/${job.space}/upload?${params}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    const token = getAccessToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      job.loaded = e.loaded;
    };
    xhr.onload = async () => {
      if (xhr.status === 401 && retry) {
        try {
          await refreshSession();
          return resolve(send(job, false));
        } catch {
          return reject(new Error('Session expirée'));
        }
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `Erreur ${xhr.status}`;
      try {
        msg = JSON.parse(xhr.responseText).message ?? msg;
      } catch {
        /* réponse non JSON */
      }
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error('Connexion interrompue'));
    xhr.onabort = () => reject(new Error('Annulé'));
    xhr.send(job.file);
  });
}

export function UploadProvider({ children }: { children: ReactNode }) {
  const jobs = useRef<Job[]>([]);
  const listeners = useRef(new Set<(space: SpaceId, dir: string) => void>());
  const [items, setItems] = useState<UploadItem[]>([]);

  const sync = useCallback(() => setItems(jobs.current.map(({ file: _f, xhr: _x, ...rest }) => ({ ...rest }))), []);

  const pump = useCallback(() => {
    const running = jobs.current.filter((j) => j.status === 'uploading').length;
    const next = jobs.current.filter((j) => j.status === 'queued').slice(0, CONCURRENCY - running);
    for (const job of next) {
      job.status = 'uploading';
      send(job)
        .then(() => {
          job.status = 'done';
          job.loaded = job.size;
          listeners.current.forEach((cb) => cb(job.space, job.dir));
        })
        .catch((err: Error) => {
          if (job.status !== 'cancelled') {
            job.status = 'error';
            job.error = err.message;
          }
        })
        .finally(() => {
          sync();
          pump();
        });
    }
    sync();
  }, [sync]);

  // Rafraîchit la progression affichée pendant les envois.
  useEffect(() => {
    const t = setInterval(() => {
      if (jobs.current.some((j) => j.status === 'uploading')) sync();
    }, 300);
    return () => clearInterval(t);
  }, [sync]);

  // Avertit avant de fermer l'onglet pendant un envoi.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (jobs.current.some((j) => j.status === 'uploading' || j.status === 'queued')) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const value: UploadApi = {
    items,
    enqueue: (space, dir, files) => {
      for (const { file, relativePath } of files) {
        jobs.current.push({ id: nextId++, file, name: file.name, relativePath, size: file.size, loaded: 0, status: 'queued', space, dir });
      }
      pump();
    },
    cancel: (id) => {
      const job = jobs.current.find((j) => j.id === id);
      if (!job) return;
      job.status = 'cancelled';
      job.xhr?.abort();
      sync();
    },
    clearFinished: () => {
      jobs.current = jobs.current.filter((j) => j.status === 'uploading' || j.status === 'queued');
      sync();
    },
    onDone: (cb) => {
      listeners.current.add(cb);
      return () => listeners.current.delete(cb);
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUploads() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useUploads doit être utilisé dans <UploadProvider>');
  return ctx;
}

/** Récupère fichiers et dossiers d'un glisser-déposer, en parcourant les sous-dossiers. */
export async function filesFromDrop(dt: DataTransfer): Promise<{ file: File; relativePath: string }[]> {
  const out: { file: File; relativePath: string }[] = [];
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => Boolean(e));
  if (!entries.length) return [...dt.files].map((file) => ({ file, relativePath: file.name }));

  const readAll = (reader: FileSystemDirectoryReader) =>
    new Promise<FileSystemEntry[]>((resolve, reject) => {
      const all: FileSystemEntry[] = [];
      const step = () => reader.readEntries((batch) => (batch.length ? (all.push(...batch), step()) : resolve(all)), reject);
      step();
    });

  async function walk(entry: FileSystemEntry, prefix: string) {
    if (entry.isFile) {
      const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
      out.push({ file, relativePath: prefix + file.name });
    } else if (entry.isDirectory) {
      const children = await readAll((entry as FileSystemDirectoryEntry).createReader());
      for (const c of children) await walk(c, `${prefix}${entry.name}/`);
    }
  }
  for (const e of entries) await walk(e, '');
  return out;
}
