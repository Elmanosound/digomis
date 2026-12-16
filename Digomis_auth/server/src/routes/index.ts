import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as auth from '../controllers/auth.controller.js';
import * as users from '../controllers/users.controller.js';
import notificationRoutes from './notifications.routes.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { sameHostUrl } from '../utils/origins.js';

const router = Router();

// Anti force brute sur la connexion et l'inscription.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Trop de tentatives, réessayez dans quelques minutes.' },
});

// ── Authentification ─────────────────────────────────────────
router.get('/auth/status', auth.status);
router.post('/auth/register', loginLimiter, auth.register);
router.post('/auth/login', loginLimiter, auth.login);
router.post('/auth/refresh', auth.refresh);
router.post('/auth/logout', auth.logout);
router.get('/auth/me', requireAuth, auth.me);
router.patch('/auth/me/password', requireAuth, auth.changePassword);

// ── Portail : applications disponibles ──────────────────────
router.get('/apps', requireAuth, (req, res) => {
  const catalog = [
    { id: 'videoclub', name: 'Videoclub', description: 'Films et séries du NAS', ...env.APPS.videoclub },
    { id: 'music', name: 'Music Station', description: 'Votre bibliothèque musicale', ...env.APPS.music },
    { id: 'cloud', name: 'Cloud', description: 'Vos fichiers personnels', ...env.APPS.cloud },
    { id: 'family', name: 'Family', description: 'Agenda, listes, budget et repas', ...env.APPS.family },
  ];
  res.json({
    apps: catalog.map(({ port, httpsPort, url, ...a }) => {
      const available = Boolean(url) || env.APPS_ENABLED.includes(a.id);
      return { ...a, available, url: url || (available ? sameHostUrl(req, { port, httpsPort }) : '') };
    }),
  });
});

// ── Administration des comptes ──────────────────────────────
router.get('/users', requireAuth, requireAdmin, users.listUsers);
router.post('/users', requireAuth, requireAdmin, users.createUser);
router.patch('/users/:id', requireAuth, requireAdmin, users.updateUser);
router.delete('/users/:id', requireAuth, requireAdmin, users.deleteUser);

// ── Notifications ───────────────────────────────────────────
router.use(notificationRoutes);

export default router;
