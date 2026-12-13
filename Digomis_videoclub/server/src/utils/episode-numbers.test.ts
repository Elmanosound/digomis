import { describe, expect, it } from 'vitest';
import { commonTitle, naturalCompare, suggestNumbers } from './episode-numbers.js';

const n = (files: string[], taken: { season: number; episode: number }[] = []) =>
  suggestNumbers(files, taken).map((x) => `${x.season}x${x.episode}`);

describe('suggestNumbers', () => {
  it('reprend SxxEyy et les dossiers de saison', () => {
    expect(n(['/f/Dark.S02E03.mkv', '/f/Saison 4/05 - Titre.mkv'])).toEqual(['2x3', '4x5']);
  });
  it('lit les numéros simples', () => {
    expect(n(['/f/Toy Story (1995).mkv', '/f/Toy Story 2 (1999).mkv', '/f/Toy Story 3 1080p x264.mkv'])).toEqual(['1x1', '1x2', '1x3']);
    expect(n(['/f/Vacances partie 2.mp4', '/f/Vacances partie 1.mp4'])).toEqual(['1x2', '1x1']);
    expect(n(['/f/Naruto 012.mkv'])).toEqual(['1x12']);
  });
  it('numérote à la suite quand rien n’est lisible', () => {
    expect(n(['/f/anniversaire.mp4', '/f/mariage.mp4'])).toEqual(['1x1', '1x2']);
  });
  it('évite les doublons et les épisodes déjà présents', () => {
    expect(n(['/a/Show 1.mkv', '/b/Show 1.mkv'])).toEqual(['1x1', '1x2']);
  });
  it('prend la suite d’une série déjà commencée, dans l’ordre', () => {
    const taken = [1, 2].map((episode) => ({ season: 1, episode }));
    expect(n(['/a/Show 1.mkv', '/a/Show 2.mkv', '/a/Show 3.mkv'], taken)).toEqual(['1x3', '1x4', '1x5']);
    expect(n(['/a/Show 3.mkv', '/a/bonus.mkv'], taken)).toEqual(['1x3', '1x4']);
    expect(n(['/a/Show S02E01.mkv'], taken)).toEqual(['2x1']);
  });
});

describe('commonTitle', () => {
  it('trouve le début commun', () => {
    expect(commonTitle(['/f/Toy Story (1995).mkv', '/f/Toy Story 2 (1999).mkv'])).toBe('Toy Story');
    expect(commonTitle(['/f/Vacances partie 1.mp4', '/f/Vacances partie 2.mp4'])).toBe('Vacances');
    expect(commonTitle(['/f/Dark.S01E01.mkv', '/f/Dark.S01E02.mkv'])).toBe('Dark');
    expect(commonTitle(['/f/Été 01.mkv', '/f/Été 02.mkv'])).toBe('Été');
  });
  it('sinon prend le dossier commun', () => {
    expect(commonTitle(['/f/Famille/anniversaire.mp4', '/f/Famille/mariage.mp4'])).toBe('Famille');
    expect(commonTitle(['/f/Famille/Saison 1/anniversaire.mp4', '/f/Famille/Saison 1/mariage.mp4'])).toBe('Famille');
    expect(commonTitle(['/a/anniversaire.mp4', '/b/mariage.mp4'])).toBe('');
  });
});

it('trie comme un humain', () => {
  expect(['ep 10', 'ep 2', 'Ep 1'].sort(naturalCompare)).toEqual(['Ep 1', 'ep 2', 'ep 10']);
});
