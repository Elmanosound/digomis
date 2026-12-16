// Nouvelles envoyées aux téléphones, par l'intermédiaire de Digomis Auth
// (Digomis_auth/server/src/routes/notifications.routes.ts).
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

interface Notice {
  topic: 'videoclub.episodes' | 'videoclub.movies';
  userIds?: string[];
  everyone?: boolean;
  /** Pas aux comptes enfants : ce n'est pas autorisé pour eux. */
  exceptChildren: boolean;
  title: string;
  body: string;
  path: string;
  tag: string;
}

async function notify(notice: Notice) {
  if (!env.NOTIFY_SECRET) return;
  try {
    const res = await fetch(`${env.AUTH_INTERNAL_URL}/api/v1/internal/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Digomis-Secret': env.NOTIFY_SECRET },
      body: JSON.stringify(notice),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) logger.warn({ status: res.status }, 'Notification refusée par Digomis Auth');
  } catch (err) {
    logger.warn({ err }, 'Digomis Auth injoignable : notification non envoyée');
  }
}

const code = (s: number, e: number) => `S${String(s).padStart(2, '0')}E${String(e).padStart(2, '0')}`;
/** « A, B et C », « A, B, C et 4 autres ». */
export function listOf(names: string[], max = 3): string {
  if (names.length <= max) return names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0] ?? '';
  return `${names.slice(0, max).join(', ')} et ${names.length - max} autre${names.length - max > 1 ? 's' : ''}`;
}

/** Après un scan : nouveaux épisodes (à ceux qui suivent la série) et nouveaux films. */
export async function announce(filePaths: string[]): Promise<void> {
  if (!env.NOTIFY_SECRET || !filePaths.length) return;
  const where = { filePath: { in: filePaths } };
  const [episodes, movies] = await Promise.all([
    prisma.episode.findMany({ where, include: { series: true }, orderBy: [{ seasonNumber: 'asc' }, { episodeNumber: 'asc' }] }),
    prisma.movie.findMany({ where, orderBy: { sortTitle: 'asc' } }),
  ]);

  const bySeries = new Map<string, typeof episodes>();
  for (const e of episodes) bySeries.set(e.seriesId, [...(bySeries.get(e.seriesId) ?? []), e]);
  for (const [seriesId, eps] of bySeries) {
    const series = eps[0].series;
    // Ceux qui suivent la série : dans leur liste, ou déjà commencée.
    const [listed, watching] = await Promise.all([
      prisma.listEntry.findMany({ where: { seriesId }, select: { userId: true } }),
      prisma.watchProgress.findMany({ where: { episode: { seriesId } }, select: { userId: true }, distinct: ['userId'] }),
    ]);
    const userIds = [...new Set([...listed, ...watching].map((r) => r.userId))];
    if (!userIds.length) continue;
    const first = eps[0];
    const last = eps.at(-1)!;
    await notify({
      topic: 'videoclub.episodes',
      userIds,
      exceptChildren: !series.kidsAllowed,
      title: series.title,
      body: eps.length === 1
        ? `Nouvel épisode : ${code(first.seasonNumber, first.episodeNumber)}${first.title ? ` · ${first.title}` : ''}`
        : `${eps.length} nouveaux épisodes (${code(first.seasonNumber, first.episodeNumber)} à ${code(last.seasonNumber, last.episodeNumber)})`,
      path: `/series/${seriesId}`,
      tag: `videoclub-series-${seriesId}`,
    });
  }

  if (movies.length) {
    await notify({
      topic: 'videoclub.movies',
      everyone: true,
      // Un film ajouté n'est jamais autorisé d'office aux enfants.
      exceptChildren: true,
      title: movies.length === 1 ? 'Nouveau film' : `${movies.length} nouveaux films`,
      body: listOf(movies.map((m) => m.title)),
      path: movies.length === 1 ? `/movies/${movies[0].id}` : '/movies?sort=added',
      tag: 'videoclub-movies',
    });
  }
}

// Un fichier copié il y a longtemps (disque branché, dossier remis) n'est pas une nouveauté.
const RECENT_MS = 30 * 24 * 3600 * 1000;
export const isRecent = (mtime: Date) => Date.now() - mtime.getTime() < RECENT_MS;
