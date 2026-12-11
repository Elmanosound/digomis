import { describe, expect, it } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { baseName, isValidName, joinVirtual, normalizeVirtual, parentOf, resolveInSpace, spaceRoot, uniqueName } from './paths.js';

const USER = '11111111-2222-3333-4444-555555555555';

describe('isValidName', () => {
  it.each(['photo.jpg', 'Été 2024', 'notes (1).txt', '.bashrc', 'a'.repeat(200)])('accepte %s', (n) => {
    expect(isValidName(n)).toBe(true);
  });
  it.each(['', '.', '..', 'a/b', 'a\\b', 'x:y', 'bad?', 'con', 'NUL.txt', ' espace', 'point.', '\u0001', 'é'.repeat(200), '.digomis-upload-x'])(
    'refuse %j',
    (n) => {
      expect(isValidName(n)).toBe(false);
    },
  );
});

describe('normalizeVirtual', () => {
  it('normalise', () => {
    expect(normalizeVirtual('Photos//2024/')).toBe('/Photos/2024');
    expect(normalizeVirtual('/')).toBe('/');
    expect(normalizeVirtual('')).toBe('/');
    expect(normalizeVirtual(undefined)).toBe('/');
  });
  it('refuse les remontées et noms interdits', () => {
    expect(() => normalizeVirtual('/a/../b')).toThrow();
    expect(() => normalizeVirtual('../../etc/passwd')).toThrow();
    expect(() => normalizeVirtual('/a/./b')).toThrow();
    expect(() => normalizeVirtual('C:\\Windows')).toThrow();
  });
  it('outils de chemin', () => {
    expect(parentOf('/a/b/c')).toBe('/a/b');
    expect(parentOf('/a')).toBe('/');
    expect(baseName('/a/b/c.txt')).toBe('c.txt');
    expect(joinVirtual('/a', 'b')).toBe('/a/b');
  });
});

describe('resolveInSpace', () => {
  it('reste dans l’espace de l’utilisateur', () => {
    const root = spaceRoot('me', USER);
    expect(resolveInSpace('me', USER, '/Docs/a.txt')).toBe(path.join(root, 'Docs', 'a.txt'));
    expect(resolveInSpace('me', USER, '/')).toBe(root);
    expect(() => resolveInSpace('me', USER, '/../../other')).toThrow();
  });
  it('espaces séparés', () => {
    expect(spaceRoot('shared', USER)).not.toBe(spaceRoot('me', USER));
    expect(() => spaceRoot('me', '../../etc')).toThrow();
  });
});

describe('uniqueName', () => {
  it('ajoute (1), (2)… en cas de conflit', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'digomis-'));
    expect(await uniqueName(dir, 'photo.jpg')).toBe('photo.jpg');
    await fs.writeFile(path.join(dir, 'photo.jpg'), '');
    expect(await uniqueName(dir, 'photo.jpg')).toBe('photo (1).jpg');
    await fs.writeFile(path.join(dir, 'photo (1).jpg'), '');
    expect(await uniqueName(dir, 'photo.jpg')).toBe('photo (2).jpg');
    await fs.mkdir(path.join(dir, 'Dossier'));
    expect(await uniqueName(dir, 'Dossier')).toBe('Dossier (1)');
    await fs.rm(dir, { recursive: true });
  });
});
