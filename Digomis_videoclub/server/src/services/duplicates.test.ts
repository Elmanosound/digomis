import { describe, expect, it } from 'vitest';
import { groupDuplicates, partNumber, type Candidate } from './duplicates.js';

const file = (id: string, size: number, ...keys: string[]): Candidate => ({
  kind: 'movie', id, filePath: `/films/${id}.mkv`, fileSize: BigInt(size), title: id, keys,
});
const ids = (files: Candidate[]) => groupDuplicates(files).map((g) => g.map((f) => f.id));

describe('groupDuplicates', () => {
  it('rapproche le même film et garde le plus gros en tête', () => {
    expect(ids([file('a', 1e9, 'film:1'), file('b', 4e9, 'film:1'), file('c', 2e9, 'film:2')])).toEqual([['b', 'a']]);
  });
  it('rapproche deux fichiers de même taille, quel que soit leur nom', () => {
    expect(ids([file('a', 1e9, 'film:1'), file('b', 1e9, 'film:2')])).toEqual([['a', 'b']]);
  });
  it('relie de proche en proche', () => {
    expect(ids([file('a', 1e9, 'film:1'), file('b', 1e9, 'film:2'), file('c', 2e9, 'film:2')])).toEqual([['c', 'a', 'b']]);
  });
  it('ignore la taille des tout petits fichiers', () => {
    expect(ids([file('a', 10, 'film:1'), file('b', 10, 'film:2')])).toEqual([]);
  });
});

describe('partNumber', () => {
  it.each([
    ['/f/Ben-Hur CD1.avi', '1'],
    ['/f/Ben-Hur.cd2.avi', '2'],
    ['/f/Fanny et Alexandre - Partie 2.mkv', '2'],
    ['/f/Kill Bill (part 1).mkv', '1'],
    ['/f/Apartment 7.mkv', ''],
    ['/f/Le Parrain 2.mkv', ''],
  ])('%s → « %s »', (name, part) => expect(partNumber(name)).toBe(part));
});
