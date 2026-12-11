// URL des contenus de fichiers (aperçus, miniatures, téléchargements, zip),
// signées avec un jeton de fichiers de 12 h renouvelé automatiquement.
import type { EntryKind, SpaceId } from '@digomis-cloud/shared';
import { api } from './api';

let token: { value: string; expires: number } | null = null;
let pending: Promise<string> | null = null;

export async function fileToken(): Promise<string> {
  if (token && token.expires - Date.now() > 10 * 60_000) return token.value;
  if (!pending) {
    pending = api<{ token: string; expiresIn: number }>('POST', '/file-token')
      .then((r) => {
        token = { value: r.token, expires: Date.now() + r.expiresIn * 1000 };
        return r.token;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

/** Jeton déjà obtenu (synchrone), pour construire des URL dans le rendu. */
export const currentFileToken = () => token?.value ?? '';

const q = (params: Record<string, string | string[]>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) (Array.isArray(v) ? v : [v]).forEach((x) => s.append(k, x));
  return s.toString();
};

export const rawUrl = (space: SpaceId, path: string, download = false) =>
  `/api/v1/raw/${space}?${q({ path, t: currentFileToken(), ...(download ? { download: '1' } : {}) })}`;

export const thumbUrl = (space: SpaceId, path: string) => `/api/v1/thumb/${space}?${q({ path, t: currentFileToken() })}`;

export const zipUrl = (space: SpaceId, paths: string[]) => `/api/v1/zip/${space}?${q({ path: paths, t: currentFileToken() })}`;

/** Déclenche un téléchargement sans quitter la page. */
export async function download(url: () => string) {
  await fileToken();
  const a = document.createElement('a');
  a.href = url();
  a.download = '';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const THUMBABLE = /\.(jpe?g|png|webp|gif|avif|tiff?|bmp)$/i;
export const hasThumb = (name: string, kind: EntryKind) => kind === 'image' && THUMBABLE.test(name);
export const previewable = (kind: EntryKind) => ['image', 'video', 'audio', 'pdf', 'text'].includes(kind);

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`;
  const units = ['Ko', 'Mo', 'Go', 'To'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0).replace('.', ',')} ${units[i]}`;
}

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `Aujourd’hui, ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

export const spaceLabel = (s: SpaceId) => (s === 'me' ? 'Mes fichiers' : 'Partagé');

/** /files/me/Photos/2024 ↔ espace + chemin. */
export function filesRoute(space: SpaceId, path: string) {
  return `/files/${space}${path === '/' ? '' : path.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * Copie dans le presse-papiers. navigator.clipboard n'existe qu'en HTTPS ou
 * sur localhost : en http://<ip-du-mini-pc>, on passe par un champ caché.
 */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    /* repli ci-dessous */
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}
