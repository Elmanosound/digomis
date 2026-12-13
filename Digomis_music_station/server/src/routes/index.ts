import { Router } from 'express';
import type { AppConfig } from '@digomis-music/shared';
import { env } from '../config/env.js';
import { browserAuthUrl } from '../utils/auth-url.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import catalogRoutes from './catalog.routes.js';
import meRoutes from './me.routes.js';
import playbackRoutes from './playback.routes.js';
import adminRoutes from './admin.routes.js';
import editRoutes from './edit.routes.js';

const router = Router();

// Configuration publique : l'auth est sur la même machine que celle que le
// navigateur utilise pour joindre Music Station.
router.get('/config', (req, res) => {
  const authUrl = browserAuthUrl(req);
  const config: AppConfig = {
    authUrl,
    authLoginUrl: env.AUTH_LOGIN_URL || `${authUrl}/login`,
    portalUrl: env.PORTAL_URL || authUrl,
  };
  res.json(config);
});

// Flux audio (jeton d'écoute) et pochettes publiques.
router.use(playbackRoutes);

router.use('/admin', requireAuth, requireAdmin, adminRoutes, editRoutes);
router.use('/me', requireAuth, meRoutes);
router.use(requireAuth, catalogRoutes);

export default router;
