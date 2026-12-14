// Dossiers exclus d'une bibliothèque : les scans ne les parcourent pas, et ce qui
// s'y trouvait quitte le catalogue. Rien ne change sur le disque.
import { prisma } from '../config/db.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { isInside } from '../utils/paths.js';

// Gardés en mémoire : un scan déjà lancé tient compte d'une exclusion toute récente.
const cache = new Map<string, string[]>();

export async function loadExcluded(libraryId: string): Promise<void> {
  const rows = await prisma.excludedFolder.findMany({ where: { libraryId }, select: { path: true } });
  cache.set(libraryId, rows.map((r) => r.path));
}

export const isExcluded = (libraryId: string, p: string): boolean =>
  cache.get(libraryId)?.some((dir) => isInside(dir, p)) ?? false;

/** Vérifie que le dossier est bien dans la bibliothèque. */
async function checkFolder(libraryId: string, folder: string) {
  const lib = await prisma.library.findUnique({ where: { id: libraryId } });
  if (!lib) throw notFound('Bibliothèque introuvable');
  if (!isInside(lib.path, folder)) throw badRequest(`Ce dossier n’est pas dans « ${lib.name} »`);
  if (isInside(folder, lib.path)) throw badRequest('C’est toute la bibliothèque : retirez-la plutôt de la liste');
}

/** Fichiers du catalogue qui se trouvent dans un dossier. */
async function filesIn(libraryId: string, folder: string) {
  const args = { where: { libraryId }, select: { id: true, filePath: true } };
  const [movies, episodes, unsorted] = await Promise.all([
    prisma.movie.findMany(args),
    prisma.episode.findMany(args),
    prisma.unsortedFile.findMany(args),
  ]);
  const inside = (rows: { id: string; filePath: string }[]) => rows.filter((r) => isInside(folder, r.filePath)).map((r) => r.id);
  return { movies: inside(movies), episodes: inside(episodes), unsorted: inside(unsorted) };
}

export async function countFilesIn(libraryId: string, folder: string): Promise<number> {
  await checkFolder(libraryId, folder);
  const f = await filesIn(libraryId, folder);
  return f.movies.length + f.episodes.length + f.unsorted.length;
}

/** Exclut un dossier ; renvoie le nombre de vidéos qui quittent le catalogue. */
export async function excludeFolder(libraryId: string, folder: string): Promise<number> {
  await checkFolder(libraryId, folder);
  const already = await prisma.excludedFolder.findMany({ where: { libraryId } });
  if (already.some((e) => isInside(e.path, folder))) throw conflict('Ce dossier est déjà exclu');
  await prisma.$transaction([
    // Ses sous-dossiers déjà exclus font maintenant double emploi.
    prisma.excludedFolder.deleteMany({ where: { id: { in: already.filter((e) => isInside(folder, e.path)).map((e) => e.id) } } }),
    prisma.excludedFolder.create({ data: { libraryId, path: folder } }),
  ]);
  // D'abord le scan en cours, pour qu'il n'ajoute plus rien ; ensuite le ménage.
  await loadExcluded(libraryId);

  const f = await filesIn(libraryId, folder);
  // Les fichiers retirés un par un restent notés : ils ne reviendront pas avec le dossier.
  const [movies, episodes, unsorted] = await prisma.$transaction([
    prisma.movie.deleteMany({ where: { id: { in: f.movies } } }),
    prisma.episode.deleteMany({ where: { id: { in: f.episodes } } }),
    prisma.unsortedFile.deleteMany({ where: { id: { in: f.unsorted } } }),
    prisma.series.deleteMany({ where: { episodes: { none: {} } } }),
  ]);
  return movies.count + episodes.count + unsorted.count;
}

/** N'exclut plus un dossier ; renvoie sa bibliothèque, à rescanner. */
export async function includeFolder(id: string): Promise<string> {
  const row = await prisma.excludedFolder.findUnique({ where: { id } });
  if (!row) throw notFound('Dossier déjà remis');
  await prisma.excludedFolder.delete({ where: { id } });
  await loadExcluded(row.libraryId);
  return row.libraryId;
}
