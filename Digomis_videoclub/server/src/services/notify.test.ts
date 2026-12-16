import { describe, expect, it } from 'vitest';
import { isRecent, listOf } from './notify.js';

describe('listOf', () => {
  it('écrit une liste lisible', () => {
    expect(listOf(['Alien'])).toBe('Alien');
    expect(listOf(['Alien', 'Matrix'])).toBe('Alien et Matrix');
    expect(listOf(['A', 'B', 'C'])).toBe('A, B et C');
    expect(listOf(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C et 2 autres');
  });
});

describe('isRecent', () => {
  it('ne compte que les fichiers récents', () => {
    expect(isRecent(new Date())).toBe(true);
    expect(isRecent(new Date(Date.now() - 60 * 24 * 3600 * 1000))).toBe(false);
  });
});
