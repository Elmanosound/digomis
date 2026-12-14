// Parcours d'un dossier de bibliothèque, interruptible et avec suivi.
import fs from 'fs/promises';
import path from 'path';

/** Corbeilles, dossiers système, et dossiers d'applis d'une copie de disque Windows : rien à indexer dedans. */
const SKIP_DIRS =
  /^(\.|@eaDir$|#recycle$|\$|System Volume Information$|lost\+found$|AppData$|Application Data$|ProgramData$|Program Files( \(x86\))?$|node_modules$)/i;

export interface FoundFile {
  path: string;
  size: bigint;
  mtime: Date;
}

export interface WalkOptions {
  accept: (fileName: string) => boolean;
  /** Dossiers à ne pas parcourir. */
  skip?: (dir: string) => boolean;
  /** Appelé avant chaque dossier ; lève une erreur pour tout arrêter. */
  onFolder?: (dir: string, found: number) => void;
}

export interface WalkResult {
  files: FoundFile[];
  /** Dossiers ou fichiers illisibles : leur contenu n'est pas « supprimé » pour autant. */
  unreadable: { path: string; reason: string }[];
}

export async function walk(root: string, { accept, skip, onFolder }: WalkOptions): Promise<WalkResult> {
  const result: WalkResult = { files: [], unreadable: [] };
  const pending = [root];
  for (let dir = pending.pop(); dir !== undefined; dir = pending.pop()) {
    onFolder?.(dir, result.files.length);
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
      result.unreadable.push({ path: dir, reason: (err as NodeJS.ErrnoException).code ?? 'erreur' });
      continue;
    }
    const isWindows = path.basename(dir).toLowerCase() === 'windows' && entries.some((e) => /^system32$/i.test(e.name));
    if (isWindows) continue;
    const subdirs: string[] = [];
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.test(entry.name) && !skip?.(full)) subdirs.push(full);
      } else if (entry.isFile() && !entry.name.startsWith('.') && accept(entry.name)) {
        try {
          const st = await fs.stat(full);
          result.files.push({ path: full, size: BigInt(st.size), mtime: st.mtime });
        } catch (err) {
          result.unreadable.push({ path: full, reason: (err as NodeJS.ErrnoException).code ?? 'erreur' });
        }
      }
    }
    pending.push(...subdirs.reverse());
  }
  return result;
}

/** Vrai si le fichier a disparu pour de bon, et n'est pas juste dans un dossier devenu illisible. */
export function isGone(filePath: string, onDisk: Set<string>, unreadable: WalkResult['unreadable']): boolean {
  return !onDisk.has(filePath) && !unreadable.some((u) => filePath === u.path || filePath.startsWith(u.path + path.sep));
}
