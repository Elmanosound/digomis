// Titres gardés sur l'appareil pour l'écoute hors connexion.
//
// Tout est dans un seul cache du navigateur (Cache API) : la liste des
// téléchargements, les fichiers audio et leurs pochettes. Le service worker
// (scripts/make-pwa.mjs) garde l'appli elle-même et sert les pochettes.
// Le cache n'existe qu'en HTTPS ou sur localhost.
import { useSyncExternalStore } from 'react';
import type { Track } from '@digomis-music/shared';
import { ApiError, getStreamToken } from './api';

/** Nom repris par le service worker. */
const CACHE = 'digomis-music-files';
const INDEX = '/offline/index.json';
const audioKey = (id: string) => `/offline/audio/${id}`;
const coverKey = (albumId: string) => `/api/v1/covers/${albumId}`;

/** Ce que l'utilisateur a choisi de garder : un album, une playlist, ses favoris, ou des titres seuls. */
export interface CollectionInfo {
  /** Ex. « album:<id> ». */
  key: string;
  title: string;
  subtitle: string;
  coverAlbumIds: string[];
}
interface Collection extends CollectionInfo {
  trackIds: string[];
}
interface Index {
  collections: Collection[];
  tracks: Record<string, Track>;
  /** Titres présents sur l'appareil → taille du fichier. */
  ready: Record<string, number>;
}
export interface OfflineState extends Index {
  loaded: boolean;
  /** Titre en cours de téléchargement. */
  current: string | null;
  error: string | null;
}

/** Titres téléchargés un par un, depuis leur menu. */
export const SINGLES = 'tracks';

export const offlineSupported = window.isSecureContext && 'caches' in window;
export const NEEDS_HTTPS = 'Le téléchargement demande l’adresse en « https://…ts.net » (voir l’accès à distance)';

let state: OfflineState = { collections: [], tracks: {}, ready: {}, loaded: false, current: null, error: null };
const listeners = new Set<() => void>();
function update(patch: Partial<OfflineState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
export function useOffline(): OfflineState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}

/** Liste relue au démarrage ; attendue par tout le reste. */
const loading: Promise<void> = (async () => {
  if (offlineSupported) {
    const saved = await (await caches.open(CACHE)).match(INDEX).then((r) => r?.json() as Promise<Index> | undefined).catch(() => undefined);
    if (saved) update(saved);
  }
  update({ loaded: true });
})().catch(() => update({ loaded: true }));

async function save() {
  const { collections, tracks, ready } = state;
  await (await caches.open(CACHE)).put(INDEX, new Response(JSON.stringify({ collections, tracks, ready } satisfies Index), { headers: { 'Content-Type': 'application/json' } }));
}

export async function hasDownloads(): Promise<boolean> {
  await loading;
  return Object.keys(state.ready).length > 0;
}
export const isDownloaded = (id: string) => id in state.ready;
export const readyTracks = (s: OfflineState, key: string): Track[] =>
  s.collections.find((c) => c.key === key)?.trackIds.filter((id) => id in s.ready && s.tracks[id]).map((id) => s.tracks[id]) ?? [];

/** Adresse locale (blob:) du titre, ou null s'il n'est pas sur l'appareil. À libérer avec revokeObjectURL. */
export async function localAudio(id: string): Promise<string | null> {
  await loading;
  if (!isDownloaded(id)) return null;
  const res = await (await caches.open(CACHE)).match(audioKey(id)).catch(() => undefined);
  return res ? URL.createObjectURL(await res.blob()) : null;
}

// ── Choisir quoi garder ──────────────────────────────────────
/** Enregistre (ou met à jour) une collection, supprime ce qui ne sert plus, puis télécharge le reste. */
async function setCollection(info: CollectionInfo, list: Track[]) {
  const tracks = { ...state.tracks };
  const ready = { ...state.ready };
  for (const t of list) {
    tracks[t.id] = t;
    if (t.id in ready && ready[t.id] !== t.fileSize) delete ready[t.id]; // fichier remplacé sur le serveur
  }
  const collection: Collection = { ...info, trackIds: [...new Set(list.map((t) => t.id))] };
  const others = state.collections.filter((c) => c.key !== info.key);
  update({ tracks, ready, collections: collection.trackIds.length ? [...others, collection] : others });
  await removeUnused();
  void resumeDownloads();
}

export async function download(info: CollectionInfo, tracks: Track[]) {
  await loading;
  // Demande au navigateur de ne pas faire le ménage dans ces fichiers.
  navigator.storage?.persist?.().catch(() => {});
  await setCollection(info, tracks);
}

/** Reprend le contenu actuel d'une collection déjà choisie (playlist modifiée, titre corrigé…). */
export async function refreshDownload(info: CollectionInfo, tracks: Track[]) {
  await loading;
  const saved = state.collections.find((c) => c.key === info.key);
  if (!saved) return;
  const { trackIds, ...savedInfo } = saved;
  const same = JSON.stringify([savedInfo, trackIds.map((id) => state.tracks[id])]) === JSON.stringify([info, [...new Map(tracks.map((t) => [t.id, t])).values()]]);
  if (!same) await setCollection(info, tracks);
}

const singles: CollectionInfo = { key: SINGLES, title: 'Titres seuls', subtitle: '', coverAlbumIds: [] };
export async function setSingle(track: Track, keep: boolean) {
  await loading;
  const current = (state.collections.find((c) => c.key === SINGLES)?.trackIds ?? []).map((id) => state.tracks[id]).filter((t) => t.id !== track.id);
  const list = keep ? [...current, track] : current;
  await (keep ? download : setCollection)({ ...singles, coverAlbumIds: [...new Set(list.filter((t) => t.hasCover).map((t) => t.albumId))].slice(0, 4) }, list);
}

export async function removeDownload(key: string) {
  update({ collections: state.collections.filter((c) => c.key !== key), error: null });
  await removeUnused();
}

async function removeUnused() {
  const used = new Set(state.collections.flatMap((c) => c.trackIds));
  const keep = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([id]) => used.has(id)));
  update({ tracks: keep(state.tracks), ready: keep(state.ready) });
  await save();
  // Tous les titres choisis, même sans « ready » : l'un d'eux est peut-être en train d'arriver.
  const wanted = new Set([INDEX, ...[...used].map(audioKey), ...Object.values(state.tracks).map((t) => coverKey(t.albumId))]);
  const cache = await caches.open(CACHE);
  for (const req of await cache.keys()) if (!wanted.has(new URL(req.url).pathname)) await cache.delete(req);
}

// ── Téléchargement, un titre à la fois ───────────────────────
const nextMissing = () => state.collections.flatMap((c) => c.trackIds).find((id) => !(id in state.ready));
let running = false;

/** Télécharge ce qui manque ; s'arrête sans réseau et reprend au prochain appel. */
export async function resumeDownloads() {
  await loading;
  if (running || !nextMissing()) return;
  running = true;
  update({ error: null });
  // Garde l'écran allumé : un téléphone en veille coupe le téléchargement.
  const wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    for (let id = nextMissing(); id; id = nextMissing()) {
      update({ current: id });
      await downloadOne(id);
    }
  } catch (err) {
    const full = (err as Error).name === 'QuotaExceededError';
    update({ error: full ? 'Plus assez de place sur cet appareil' : 'Téléchargement interrompu : il reprendra avec la connexion' });
  } finally {
    running = false;
    update({ current: null });
    wakeLock?.release().catch(() => {});
  }
}

async function downloadOne(id: string) {
  const cache = await caches.open(CACHE);
  const track = state.tracks[id];
  const request = async (force: boolean) =>
    fetch(`/api/v1/stream/${id}?t=${encodeURIComponent(await getStreamToken(force))}`, { cache: 'no-store' });
  let res = await request(false);
  if (res.status === 401) res = await request(true);
  if (res.status === 404) {
    // Retiré du catalogue, ou fichier absent : on l'oublie.
    update({ collections: state.collections.map((c) => ({ ...c, trackIds: c.trackIds.filter((t) => t !== id) })).filter((c) => c.trackIds.length) });
    return removeUnused();
  }
  if (!res.ok) throw new ApiError(res.status, 'Téléchargement impossible');
  await cache.put(audioKey(id), res);
  if (track.hasCover && !(await cache.match(coverKey(track.albumId)))) await cache.add(coverKey(track.albumId)).catch(() => {});
  if (!nextWanted(id)) return void (await cache.delete(audioKey(id))); // retiré de la liste entre-temps
  update({ ready: { ...state.ready, [id]: track.fileSize } });
  await save();
}
const nextWanted = (id: string) => state.collections.some((c) => c.trackIds.includes(id));
