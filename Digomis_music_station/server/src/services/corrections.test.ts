import { describe, expect, it } from 'vitest';
import { albumAfterRenames, albumKey, catalogLock, type Renames } from './corrections.js';

const renames: Renames = {
  artists: new Map([['beatles', 'The Beatles']]),
  albums: new Map([[albumKey('The Beatles', 'help'), ['The Beatles', 'Help!']]]),
};

describe('albumAfterRenames', () => {
  it('traduit l’artiste puis l’album', () => {
    expect(albumAfterRenames(renames, 'beatles', 'help')).toEqual(['The Beatles', 'Help!']);
    expect(albumAfterRenames(renames, 'beatles', 'Revolver')).toEqual(['The Beatles', 'Revolver']);
  });
  it('ne touche pas au même titre chez un autre artiste', () => {
    expect(albumAfterRenames(renames, 'Bananarama', 'help')).toEqual(['Bananarama', 'help']);
  });
});

describe('catalogLock', () => {
  it('exécute un travail à la fois, même après une erreur', async () => {
    const log: string[] = [];
    const work = (name: string, fail = false) =>
      catalogLock(async () => {
        log.push(`${name}+`);
        await new Promise((r) => setTimeout(r, 5));
        log.push(`${name}-`);
        if (fail) throw new Error('raté');
        return name;
      });
    const results = await Promise.allSettled([work('a', true), work('b'), work('c')]);
    expect(log).toEqual(['a+', 'a-', 'b+', 'b-', 'c+', 'c-']);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'fulfilled']);
  });
});
