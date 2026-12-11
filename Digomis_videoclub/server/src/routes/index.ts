import { Router } from 'express';
import type { AppConfig } from '@digomis-videoclub/shared';
import { env, tmdbEnabled } from '../config/env.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { badRequest } from '../utils/errors.js';
import { getCachedImage, isValidImage } from '../services/images.js';
import catalogRoutes from './catalog.routes.js';
import playbackRoutes from './playback.routes.js';
import adminRoutes from './admin.routes.js';

const router = Router();

// Configuration publique lue par le client au démarrage : évite de devoir
// recompiler le front quand l'adresse du NAS change.
router.get('/config', (req, res) => {
  // Même machine que celle que le navigateur utilise pour joindre le Videoclub.
  const sameHost = `${req.protocol}://${req.hostname}:${env.AUTH_PORT}`;
  const authUrl = env.AUTH_URL || sameHost;
  const config: AppConfig = {
    authUrl,
    authLoginUrl: env.AUTH_LOGIN_URL || `${authUrl}/login`,
    portalUrl: env.PORTAL_URL || authUrl,
    tmdbEnabled,
  };
  res.json(config);
});

// Images TMDB mises en cache (publiques : ce ne sont que des affiches).
router.get('/images/:size/:file', async (req, res) => {
  const { size, file } = req.params;
  if (!isValidImage(size, file)) throw badRequest('Image invalide');
  const local = await getCachedImage(size, file);
  res.sendFile(local, { maxAge: '30d', immutable: true });
});

// Flux vidéo, sous-titres (liens signés) et progression.
router.use(playbackRoutes);

// Catalogue : tout utilisateur Digomis connecté.
router.use(requireAuth, catalogRoutes);

// Administration : réservée aux admins Digomis.
router.use('/admin', requireAuth, requireAdmin, adminRoutes);

export default router;
