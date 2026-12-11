// Opérations sur les fichiers : lister, créer, envoyer, renommer, déplacer,
// copier, mettre à la corbeille, rechercher, calculer l'espace occupé.
import fs from 'fs/promises';
import { createWriteStream } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';
import type { Readable } from 'stream';
import mime from 'mime-types';
import type { EntryKind, FileEntry, SpaceId } from '@digomis-cloud/shared';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { HttpError, notFound } from '../utils/errors.js';
import {
  UPLOAD_TMP_PREFIX,
  assertValidName,
  baseName,
  ensureSpaceRoot,
  joinVirtual,
  normalizeVirtual,
  parentOf,
  resolveInSpace,
  spaceRoot,
  trashDir,
  uniqueName,
} from '../utils/paths.js';

export function kindOf(name: string, isDir: boolean): { mime: string | null; kind: EntryKind } {
  if (isDir) return { mime: null, kind: 'folder' };
  const m = mime.lookup(name) || null;
  const ext = path.extname(name).toLowerCase();
  let kind: EntryKind = 'other';
  if (m?.startsWith('image/')) kind = 'image';
  else if (m?.startsWith('video/') || ext === '.mkv') kind = 'video';
  else if (m?.startsWith('audio/')) kind = 'audio';
  else if (m === 'application/pdf') kind = 'pdf';
  else if (m?.startsWith('text/') || ['.md', '.json', '.log', '.csv', '.yml', '.yaml', '.ini', '.conf', '.sh', '.ts', '.js', '.py'].includes(ext)) kind = 'text';
  else if (['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz'].includes(ext)) kind = 'archive';
  else if (['.doc', '.docx', '.odt', '.xls', '.xlsx', '.ods', '.ppt', '.pptx', '.odp', '.rtf', '.epub'].includes(ext)) kind = 'document';
  return { mime: m, kind };
}

/** Les fichiers cachés techniques ne sont jamais montrés. */
const hidden = (name: string) => name.startsWith(UPLOAD_TMP_PREFIX) || name === '.DS_Store' || name === 'Thumbs.db' || name === '@eaDir';

async function entryFor(dirVirtual: string, dirAbs: string, name: string): Promise<FileEntry | null> {
  const st = await fs.lstat(path.join(dirAbs, name)).catch(() => null);
  // Les liens symboliques sont ignorés : ils pourraient pointer hors de l'espace.
  if (!st || st.isSymbolicLink() || !(st.isFile() || st.isDirectory())) return null;
  const isDir = st.isDirectory();
  return {
    name,
    path: joinVirtual(dirVirtual, name),
    isDir,
    size: isDir ? 0 : st.size,
    modifiedAt: st.mtime.toISOString(),
    ...kindOf(name, isDir),
  };
}

export async function listFolder(space: SpaceId, userId: string, virtual: string): Promise<FileEntry[]> {
  await ensureSpaceRoot(space, userId);
  const dirAbs = resolveInSpace(space, userId, virtual);
  const st = await fs.stat(dirAbs).catch(() => null);
  if (!st?.isDirectory()) throw notFound('Dossier introuvable');
  const names = (await fs.readdir(dirAbs)).filter((n) => !hidden(n));
  const entries = (await Promise.all(names.map((n) => entryFor(normalizeVirtual(virtual), dirAbs, n)))).filter(
    (e): e is FileEntry => e !== null,
  );
  // Dossiers d'abord, puis tri naturel (« 2 » avant « 10 »).
  return entries.sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' }) : a.isDir ? -1 : 1));
}

export async function statEntry(space: SpaceId, userId: string, virtual: string): Promise<{ abs: string; entry: FileEntry }> {
  const abs = resolveInSpace(space, userId, virtual);
  const v = normalizeVirtual(virtual);
  if (v === '/') throw new HttpError(400, 'Opération impossible sur la racine');
  const entry = await entryFor(parentOf(v), path.dirname(abs), baseName(v));
  if (!entry) throw notFound(`Introuvable : ${v}`);
  return { abs, entry };
}

export async function createFolder(space: SpaceId, userId: string, parent: string, name: string): Promise<FileEntry> {
  assertValidName(name);
  await ensureSpaceRoot(space, userId);
  const parentAbs = resolveInSpace(space, userId, parent);
  const target = path.join(parentAbs, name);
  try {
    await fs.mkdir(target);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') throw new HttpError(409, `« ${name} » existe déjà`);
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw notFound('Dossier parent introuvable');
    throw err;
  }
  return (await entryFor(normalizeVirtual(parent), parentAbs, name))!;
}

/**
 * Enregistre un fichier envoyé (corps brut de la requête). `relativePath`
 * permet d'envoyer un dossier entier : « Vacances/Jour 1/photo.jpg ».
 * Écriture dans un fichier temporaire puis renommage : jamais de fichier à moitié écrit.
 */
export async function saveUpload(opts: {
  space: SpaceId;
  userId: string;
  dir: string;
  relativePath: string;
  body: Readable;
  conflict: 'rename' | 'replace';
  maxBytes: number;
}): Promise<FileEntry> {
  const rel = normalizeVirtual(opts.relativePath);
  if (rel === '/') throw new HttpError(400, 'Nom de fichier manquant');
  await ensureSpaceRoot(opts.space, opts.userId);
  const targetVirtual = normalizeVirtual(`${opts.dir}/${rel}`);
  const targetDirVirtual = parentOf(targetVirtual);
  const targetDirAbs = resolveInSpace(opts.space, opts.userId, targetDirVirtual);
  await fs.mkdir(targetDirAbs, { recursive: true });

  const tmp = path.join(targetDirAbs, `${UPLOAD_TMP_PREFIX}${crypto.randomBytes(8).toString('hex')}`);
  let written = 0;
  opts.body.on('data', (chunk: Buffer) => {
    written += chunk.length;
    if (opts.maxBytes > 0 && written > opts.maxBytes) {
      opts.body.destroy(new HttpError(413, `Fichier trop volumineux (maximum ${Math.round(opts.maxBytes / 1e6)} Mo)`));
    }
  });
  try {
    await pipeline(opts.body, createWriteStream(tmp));
  } catch (err) {
    await fs.rm(tmp, { force: true });
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'Envoi interrompu');
  }

  let name = baseName(targetVirtual);
  if (opts.conflict === 'rename') name = await uniqueName(targetDirAbs, name);
  else {
    const existing = await fs.lstat(path.join(targetDirAbs, name)).catch(() => null);
    if (existing?.isDirectory()) {
      await fs.rm(tmp, { force: true });
      throw new HttpError(409, `Un dossier « ${name} » existe déjà`);
    }
  }
  await fs.rename(tmp, path.join(targetDirAbs, name));
  return (await entryFor(targetDirVirtual, targetDirAbs, name))!;
}

export async function rename(space: SpaceId, userId: string, virtual: string, newName: string): Promise<FileEntry> {
  assertValidName(newName);
  const { abs } = await statEntry(space, userId, virtual);
  const dirAbs = path.dirname(abs);
  if (baseName(normalizeVirtual(virtual)) === newName) return (await statEntry(space, userId, virtual)).entry;
  // Changement de casse seule (« photo » → « Photo ») autorisé même sur un disque insensible à la casse.
  const caseOnly = baseName(normalizeVirtual(virtual)).toLowerCase() === newName.toLowerCase();
  if (!caseOnly && (await fs.lstat(path.join(dirAbs, newName)).catch(() => null))) {
    throw new HttpError(409, `« ${newName} » existe déjà`);
  }
  await fs.rename(abs, path.join(dirAbs, newName));
  return (await entryFor(parentOf(normalizeVirtual(virtual)), dirAbs, newName))!;
}

async function moveAcrossDevices(src: string, dest: string) {
  try {
    await fs.rename(src, dest);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
    // Deux disques différents : copie puis suppression.
    await fs.cp(src, dest, { recursive: true, errorOnExist: true, force: false });
    await fs.rm(src, { recursive: true, force: true });
  }
}

/** Déplace ou copie des éléments vers un dossier (éventuellement d'un autre espace). */
export async function transfer(opts: {
  userId: string;
  items: { space: SpaceId; path: string }[];
  destSpace: SpaceId;
  destPath: string;
  copy: boolean;
}): Promise<FileEntry[]> {
  await ensureSpaceRoot(opts.destSpace, opts.userId);
  const destVirtual = normalizeVirtual(opts.destPath);
  const destAbs = resolveInSpace(opts.destSpace, opts.userId, destVirtual);
  const destStat = await fs.stat(destAbs).catch(() => null);
  if (!destStat?.isDirectory()) throw notFound('Dossier de destination introuvable');

  const results: FileEntry[] = [];
  for (const item of opts.items) {
    const { abs, entry } = await statEntry(item.space, opts.userId, item.path);
    // Interdit de mettre un dossier dans lui-même.
    const rel = path.relative(abs, destAbs);
    if (entry.isDir && (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)))) {
      throw new HttpError(400, `Impossible de placer « ${entry.name} » dans lui-même`);
    }
    if (!opts.copy && path.dirname(abs) === destAbs) {
      results.push(entry); // déjà au bon endroit
      continue;
    }
    const name = await uniqueName(destAbs, entry.name);
    const target = path.join(destAbs, name);
    if (opts.copy) await fs.cp(abs, target, { recursive: true, errorOnExist: true, force: false });
    else await moveAcrossDevices(abs, target);
    results.push((await entryFor(destVirtual, destAbs, name))!);
  }
  return results;
}

/** Taille totale d'un fichier ou d'un dossier (récursif). */
export async function sizeOf(abs: string): Promise<number> {
  const st = await fs.lstat(abs).catch(() => null);
  if (!st || st.isSymbolicLink()) return 0;
  if (!st.isDirectory()) return st.size;
  const names = await fs.readdir(abs).catch(() => []);
  let total = 0;
  for (const n of names) total += await sizeOf(path.join(abs, n));
  return total;
}

/** Met des éléments à la corbeille (déplacés dans STORAGE_DIR/.trash). */
export async function trashItems(space: SpaceId, userId: string, paths: string[]): Promise<number> {
  await fs.mkdir(trashDir(), { recursive: true });
  let count = 0;
  for (const p of paths) {
    const { abs, entry } = await statEntry(space, userId, p);
    const size = await sizeOf(abs);
    const item = await prisma.trashItem.create({
      data: { userId, space, originalPath: entry.path, name: entry.name, isDir: entry.isDir, size: BigInt(size) },
    });
    try {
      await moveAcrossDevices(abs, path.join(trashDir(), item.id));
      count++;
    } catch (err) {
      await prisma.trashItem.delete({ where: { id: item.id } });
      throw err;
    }
  }
  return count;
}

/** Restaure un élément à son emplacement d'origine (renommé si la place est prise). */
export async function restoreItem(userId: string, id: string): Promise<FileEntry> {
  const item = await prisma.trashItem.findFirst({ where: { id, userId } });
  if (!item) throw notFound('Élément introuvable dans la corbeille');
  const space = item.space as SpaceId;
  const parentVirtual = parentOf(item.originalPath);
  const parentAbs = resolveInSpace(space, userId, parentVirtual);
  await fs.mkdir(parentAbs, { recursive: true });
  const name = await uniqueName(parentAbs, item.name);
  await moveAcrossDevices(path.join(trashDir(), item.id), path.join(parentAbs, name));
  await prisma.trashItem.delete({ where: { id: item.id } });
  return (await entryFor(parentVirtual, parentAbs, name))!;
}

export async function deleteForever(userId: string, ids?: string[]): Promise<number> {
  const items = await prisma.trashItem.findMany({ where: { userId, ...(ids ? { id: { in: ids } } : {}) } });
  for (const it of items) await fs.rm(path.join(trashDir(), it.id), { recursive: true, force: true });
  await prisma.trashItem.deleteMany({ where: { id: { in: items.map((i) => i.id) } } });
  return items.length;
}

/** Vide automatiquement ce qui est à la corbeille depuis plus de TRASH_DAYS jours. */
export async function purgeOldTrash(): Promise<void> {
  const limit = new Date(Date.now() - env.TRASH_DAYS * 24 * 3600 * 1000);
  const old = await prisma.trashItem.findMany({ where: { deletedAt: { lt: limit } } });
  for (const it of old) await fs.rm(path.join(trashDir(), it.id), { recursive: true, force: true });
  if (old.length) {
    await prisma.trashItem.deleteMany({ where: { id: { in: old.map((i) => i.id) } } });
    logger.info({ count: old.length }, 'Corbeille : éléments anciens supprimés');
  }
}

/** Recherche par nom dans un espace (parcours du disque, résultats limités). */
export async function search(space: SpaceId, userId: string, query: string, limit = 200): Promise<FileEntry[]> {
  const root = await ensureSpaceRoot(space, userId);
  const q = query.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const hits: FileEntry[] = [];
  const queue: { abs: string; virtual: string }[] = [{ abs: root, virtual: '/' }];
  while (queue.length && hits.length < limit) {
    const { abs, virtual } = queue.shift()!;
    const names = await fs.readdir(abs).catch(() => [] as string[]);
    for (const n of names) {
      if (hidden(n)) continue;
      const e = await entryFor(virtual, abs, n);
      if (!e) continue;
      if (n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(q)) hits.push(e);
      if (e.isDir) queue.push({ abs: path.join(abs, n), virtual: e.path });
      if (hits.length >= limit) break;
    }
  }
  return hits;
}

// Espace occupé : calcul récursif, mis en cache une minute.
const usageCache = new Map<string, { at: number; bytes: number }>();
export async function spaceUsage(space: SpaceId, userId: string): Promise<number> {
  const root = spaceRoot(space, userId);
  const cached = usageCache.get(root);
  if (cached && Date.now() - cached.at < 60_000) return cached.bytes;
  const bytes = await sizeOf(root);
  usageCache.set(root, { at: Date.now(), bytes });
  return bytes;
}
export const invalidateUsage = () => usageCache.clear();

export async function diskInfo(): Promise<{ totalBytes: number; freeBytes: number } | null> {
  try {
    await fs.mkdir(env.STORAGE_DIR, { recursive: true });
    const s = await fs.statfs(env.STORAGE_DIR);
    return { totalBytes: s.blocks * s.bsize, freeBytes: s.bavail * s.bsize };
  } catch {
    return null;
  }
}
