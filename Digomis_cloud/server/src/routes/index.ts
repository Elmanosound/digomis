import { Router } from 'express';
import type { AppConfig } from '@digomis-cloud/shared';
import { env } from '../config/env.js';
import { browserAuthUrl } from '../utils/auth-url.js';
import { requireAuth } from '../middleware/auth.js';
import filesRoutes from './files.routes.js';
import rawRoutes from './raw.routes.js';
import trashRoutes from './trash.routes.js';
import { publicRouter, sharesRouter } from './shares.routes.js';

const router = Router();

router.get('/config', (req, res) => {
  const authUrl = browserAuthUrl(req);
  const config: AppConfig = {
    authUrl,
    authLoginUrl: env.AUTH_LOGIN_URL || `${authUrl}/login`,
    portalUrl: env.PORTAL_URL || authUrl,
    maxUploadBytes: env.MAX_UPLOAD_MB * 1024 * 1024,
  };
  res.json(config);
});

// Accès par jeton dans l'URL (fichiers) ou sans compte (liens publics).
router.use(rawRoutes);
router.use(publicRouter);
router.use(sharesRouter);

router.use(requireAuth, filesRoutes);
router.use(requireAuth, trashRoutes);

export default router;
