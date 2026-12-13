// Petites fonctions de normalisation des tags.

/** Clé de tri : sans article initial ni accents (« The Beatles » → « beatles »). */
export function sortKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^(the|a|an|le|la|les|l'|un|une|des)\s+/i, '')
    .replace(/^l'/i, '')
    .toLowerCase()
    .trim();
}

export const UNKNOWN_ARTIST = 'Artiste inconnu';
export const UNKNOWN_ALBUM = 'Album inconnu';
export const VARIOUS_ARTISTS = 'Artistes variés';

/**
 * Répare le texte UTF-8 lu à tort en Latin-1 (« Ã©tÃ© » → « été ») : fréquent
 * dans les tags WAV/RIFF et les vieux ID3v1 écrits par des logiciels récents.
 */
export function fixMojibake(s: string): string {
  if (!/[ÃÂ][\u0080-¿]/.test(s) || /[^\u0000-ÿ]/.test(s)) return s;
  const decoded = Buffer.from(s, 'latin1').toString('utf8');
  return decoded.includes('�') ? s : decoded;
}

/** Nettoie un tag texte (encodage, espaces, valeurs vides). */
export function cleanTag(value: string | string[] | undefined | null): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  if (typeof v !== 'string') return null;
  // PostgreSQL refuse le caractère nul, que certains vieux tags contiennent.
  const t = fixMojibake(v).replace(/[\0\s]+/g, ' ').trim();
  return t || null;
}

/** "01 - Titre.mp3" → { trackNumber: 1, title: "Titre" } quand les tags manquent. */
export function parseTrackFileName(stem: string): { trackNumber: number | null; title: string } {
  const m = /^(?:(\d{1,2})[-.])?(\d{1,3})(?:\s*[-._)]\s*|\s+)(.+)$/.exec(stem.trim());
  if (m) return { trackNumber: parseInt(m[2], 10), title: m[3].replace(/_/g, ' ').trim() };
  return { trackNumber: null, title: stem.replace(/_/g, ' ').trim() };
}

/** Le genre peut être un tableau ou "(13)Pop" (vieux ID3v1) : on garde un libellé propre. */
export function cleanGenre(genre: string[] | undefined): string | null {
  const g = cleanTag(genre ?? null);
  if (!g) return null;
  return g.replace(/^\(\d+\)/, '').trim() || null;
}
