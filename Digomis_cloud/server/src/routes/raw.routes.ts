// Contenu des fichiers via un jeton dans l'URL (?t=…) : téléchargement, aperçu,
// miniatures, zip. Utilisable directement dans <img>, <video> ou un lien.
import { Router, type Request } from 'express';
import fs from 'fs/promises';
import { HttpError } from '../utils/errors.js';
import { verifyFileToken } from '../utils/file-token.js';
import { assertSpace, normalizeVirtual, resolveInSpace } from '../utils/paths.js';
import { kindOf, statEntry } from '../services/storage.js';
import { canThumb, sendZip, thumbnail } from '../services/media.js';

const router = Router();

async function tokenUser(req: Request): Promise<string> {
  const userId = await verifyFileToken(req.query.t);
  if (!userId) throw new HttpError(401, 'Lien expiré : rechargez la page');
  return userId;
}

/** Envoie un fichier en aperçu (inline) ou en téléchargement, avec prise en charge du Range. */
export function sendFileContent(res: import('express').Response, abs: string, name: string, download: boolean) {
  const { mime } = kindOf(name, false);
  if (download) res.attachment(name);
  else res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(name)}`);
  // Un fichier HTML/SVG envoyé par un utilisateur ne doit pas s'exécuter dans la page.
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const safeType = mime && !/html|svg|xml|javascript/.test(mime) ? mime : 'application/octet-stream';
  res.sendFile(abs, { acceptRanges: true, dotfiles: 'allow', headers: { 'Content-Type': safeType, 'Cache-Control': 'private, max-age=300' } });
}

router.get('/raw/:space', async (req, res) => {
  const userId = await tokenUser(req);
  const space = assertSpace(req.params.space);
  const { abs, entry } = await statEntry(space, userId, normalizeVirtual(req.query.path));
  if (entry.isDir) throw new HttpError(400, 'C’est un dossier : utilisez le téléchargement zip');
  sendFileContent(res, abs, entry.name, req.query.download === '1');
});

router.get('/thumb/:space', async (req, res) => {
  const userId = await tokenUser(req);
  const space = assertSpace(req.params.space);
  const { abs, entry } = await statEntry(space, userId, normalizeVirtual(req.query.path));
  if (entry.isDir || !canThumb(entry.name)) throw new HttpError(415, 'Pas de miniature pour ce type');
  try {
    res.sendFile(await thumbnail(abs), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=86400' } });
  } catch {
    throw new HttpError(415, 'Image illisible');
  }
});

// Zip d'un ou plusieurs éléments d'un même dossier : ?path=/a&path=/b
router.get('/zip/:space', async (req, res) => {
  const userId = await tokenUser(req);
  const space = assertSpace(req.params.space);
  const raw = req.query.path;
  const paths = (Array.isArray(raw) ? raw : [raw]).map((p) => normalizeVirtual(p));
  if (!paths.length || paths.includes('/')) {
    // Tout l'espace : autorisé, c'est le dossier racine de l'utilisateur.
    if (paths.includes('/')) {
      const root = resolveInSpace(space, userId, '/');
      await fs.mkdir(root, { recursive: true });
      return sendZip(res, space === 'me' ? 'Mes fichiers.zip' : 'Partagé.zip', [{ abs: root, name: space === 'me' ? 'Mes fichiers' : 'Partagé', isDir: true }]);
    }
    throw new HttpError(400, 'Rien à télécharger');
  }
  const items = await Promise.all(paths.map((p) => statEntry(space, userId, p)));
  const zipName = items.length === 1 ? `${items[0].entry.name}.zip` : 'Digomis Cloud.zip';
  await sendZip(res, zipName, items.map(({ abs, entry }) => ({ abs, name: entry.name, isDir: entry.isDir })));
});

export default router;
