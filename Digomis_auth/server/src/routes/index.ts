import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as auth from '../controllers/auth.controller.js';
import * as users from '../controllers/users.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { env } from '../config/env.js';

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
router.get('/apps', requireAuth, (_req, res) => {
  const catalog = [
    { id: 'videoclub', name: 'Videoclub', description: 'Films et séries du NAS', url: env.APPS.videoclub },
    { id: 'music', name: 'Music Station', description: 'Votre bibliothèque musicale', url: env.APPS.music },
    { id: 'cloud', name: 'Cloud', description: 'Vos fichiers personnels', url: env.APPS.cloud },
  ];
  res.json({ apps: catalog.map((a) => ({ ...a, available: Boolean(a.url) })) });
});

// ── Administration des comptes ──────────────────────────────
router.get('/users', requireAuth, requireAdmin, users.listUsers);
router.post('/users', requireAuth, requireAdmin, users.createUser);
router.patch('/users/:id', requireAuth, requireAdmin, users.updateUser);
router.delete('/users/:id', requireAuth, requireAdmin, users.deleteUser);

export default router;
