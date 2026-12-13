import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { isGone, walk } from './walk.js';

let root: string;
const put = async (p: string) => {
  const full = path.join(root, p);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, 'x');
};
const accept = (n: string) => n.endsWith('.ok');

beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'walk-'));
  for (const p of [
    'a.ok', 'b.txt', 'Dossier/c.ok', 'Dossier/Sous/d.ok', '._a.ok', '.cache/e.ok', '$RECYCLE.BIN/f.ok',
    'Emmanuel/AppData/Local/g.ok', 'Program Files (x86)/h.ok', 'Windows/System32/x.txt', 'Windows/Media/i.ok',
    'Artiste/Windows/j.ok',
  ]) await put(p);
});
afterAll(() => fs.rm(root, { recursive: true, force: true }));

describe('walk', () => {
  it('trouve les fichiers et ignore les dossiers système', async () => {
    const { files, unreadable } = await walk(root, { accept });
    const names = files.map((f) => path.relative(root, f.path).split(path.sep).join('/')).sort();
    expect(names).toEqual(['Artiste/Windows/j.ok', 'Dossier/Sous/d.ok', 'Dossier/c.ok', 'a.ok']);
    expect(unreadable).toEqual([]);
  });

  it('s’arrête dès que le suivi lève une erreur', async () => {
    let seen = 0;
    await expect(walk(root, { accept, onFolder: () => { if (++seen === 2) throw new Error('stop'); } })).rejects.toThrow('stop');
    expect(seen).toBe(2);
  });

  it('signale un dossier illisible sans considérer son contenu comme supprimé', async () => {
    const missing = path.join(root, 'absent');
    const { unreadable } = await walk(missing, { accept });
    expect(unreadable).toEqual([{ path: missing, reason: 'ENOENT' }]);
    expect(isGone(path.join(missing, 'z.ok'), new Set(), unreadable)).toBe(false);
    expect(isGone(path.join(root, 'absent2', 'z.ok'), new Set(), unreadable)).toBe(true);
  });
});
