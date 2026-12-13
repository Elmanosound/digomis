import { describe, expect, it } from 'vitest';
import { cleanGenre, cleanTag, fixMojibake, parseTrackFileName, sortKey } from './text.js';

describe('cleanTag', () => {
  it('retire les caractères nuls', () => {
    expect(cleanTag('Post Malone\0\0')).toBe('Post Malone');
    expect(cleanTag('\0')).toBeNull();
  });
});

describe('sortKey', () => {
  it('ignore articles et accents', () => {
    expect(sortKey('The Beatles')).toBe('beatles');
    expect(sortKey('Les Négresses Vertes')).toBe('negresses vertes');
    expect(sortKey("L'Impératrice")).toBe('imperatrice');
    expect(sortKey('Édith Piaf')).toBe('edith piaf');
  });
});

describe('parseTrackFileName', () => {
  it.each([
    ['01 - Come Together', 1, 'Come Together'],
    ['07. Hey Jude', 7, 'Hey Jude'],
    ['1-03 Something', 3, 'Something'],
    ['12_Let_It_Be', 12, 'Let It Be'],
    ['Imagine', null, 'Imagine'],
  ])('%s', (stem, trackNumber, title) => {
    expect(parseTrackFileName(stem)).toEqual({ trackNumber, title });
  });
});

describe('fixMojibake', () => {
  it('répare l’UTF-8 lu en Latin-1', () => {
    expect(fixMojibake(Buffer.from('Été indien', 'utf8').toString('latin1'))).toBe('Été indien');
    expect(fixMojibake(Buffer.from('Océan', 'utf8').toString('latin1'))).toBe('Océan');
  });
  it('laisse le texte correct intact', () => {
    expect(fixMojibake('Été indien')).toBe('Été indien');
    expect(fixMojibake('Ça va')).toBe('Ça va');
    expect(fixMojibake('Björk')).toBe('Björk');
  });
});

describe('cleanTag / cleanGenre', () => {
  it('nettoie les valeurs', () => {
    expect(cleanTag('  Daft   Punk ')).toBe('Daft Punk');
    expect(cleanTag('')).toBeNull();
    expect(cleanTag(['Rock', 'Pop'])).toBe('Rock');
    expect(cleanGenre(['(13)Pop'])).toBe('Pop');
    expect(cleanGenre(undefined)).toBeNull();
  });
});
