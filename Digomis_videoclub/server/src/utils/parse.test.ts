import { describe, expect, it } from 'vitest';
import { parseEpisode, parseMovie, parseTitle, seasonFromFolder, sortTitle } from './parse.js';

describe('parseTitle', () => {
  it.each([
    ['The Matrix (1999)', 'The Matrix', 1999],
    ['The.Matrix.1999.1080p.BluRay.x264-GROUP', 'The Matrix', 1999],
    ['Le_Fabuleux_Destin_d_Amelie_Poulain_2001_MULTi_1080p', 'Le Fabuleux Destin d Amelie Poulain', 2001],
    ["2001 L'Odyssée de l'espace (1968)", "2001 L'Odyssée de l'espace", 1968],
    ['Blade Runner 2049 (2017) [4K HDR]', 'Blade Runner 2049', 2017],
    ['Inception.MULTi.1080p.WEB-DL', 'Inception', null],
    ['Amélie', 'Amélie', null],
    ['1917.2019.1080p', '1917', 2019],
  ])('%s', (input, title, year) => {
    expect(parseTitle(input)).toEqual({ title, year });
  });
});

describe('parseMovie', () => {
  it('utilise le dossier parent quand le fichier est peu parlant', () => {
    expect(parseMovie('/media/Films/Le Prénom (2012)/lp-1080p.mkv')).toEqual({ title: 'Le Prénom', year: 2012 });
    expect(parseMovie('/media/Films/Intouchables (2011)/movie.mp4')).toEqual({ title: 'Intouchables', year: 2011 });
  });
  it('garde le nom du fichier quand il a une année', () => {
    expect(parseMovie('/media/Films/Divers/Heat.1995.mkv')).toEqual({ title: 'Heat', year: 1995 });
  });
});

describe('parseEpisode', () => {
  it.each([
    ['/s/Breaking Bad/Season 01/Breaking.Bad.S01E02.720p.mkv', 1, 2, 'Breaking Bad'],
    ['/s/Lupin/Lupin.s2e10.mp4', 2, 10, 'Lupin'],
    ['/s/Friends/Friends - 3x05 - The One.avi', 3, 5, 'Friends'],
    ['/s/Dark/Saison 2/E03.mkv', 2, 3, null],
    ['/s/Dark/Season 1/05 - Truths.mkv', 1, 5, null],
    ['/s/Kaamelott/Kaamelott Saison 1 Episode 12.mkv', 1, 12, 'Kaamelott'],
  ])('%s', (file, season, episode, showName) => {
    expect(parseEpisode(file)).toEqual({ season, episode, showName });
  });

  it('renvoie null sans numéro exploitable', () => {
    expect(parseEpisode('/s/Show/bonus-interview.mkv')).toBeNull();
  });
});

describe('seasonFromFolder', () => {
  it.each([
    ['Season 01', 1],
    ['Saison 2', 2],
    ['S03', 3],
    ['Specials', 0],
    ['Extras', 0],
    ['Breaking Bad', null],
  ])('%s', (folder, expected) => {
    expect(seasonFromFolder(folder)).toBe(expected);
  });
});

describe('sortTitle', () => {
  it('ignore articles et accents', () => {
    expect(sortTitle('The Matrix')).toBe('matrix');
    expect(sortTitle('Le Prénom')).toBe('prenom');
    expect(sortTitle("L'Été meurtrier")).toBe('ete meurtrier');
  });
});
