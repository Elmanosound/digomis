import { Router } from 'express';
import type { AppConfig } from '@digomis-family/shared';
import { env } from '../config/env.js';
import { lanHost } from '../utils/lan.js';
import authRoutes from './auth.routes.js';
import familyRoutes from './family.routes.js';
import calendarRoutes from './calendar.routes.js';
import listRoutes from './list.routes.js';
import messageRoutes from './message.routes.js';
import mediaRoutes from './media.routes.js';
import locationRoutes from './location.routes.js';
import budgetRoutes from './budget.routes.js';
import mealRoutes from './meal.routes.js';
import googleRoutes from './google.routes.js';
import chatRoutes from './chat.routes.js';

const router = Router();

// Configuration publique lue par le client au démarrage.
router.get('/config', (req, res) => {
  // Même machine que celle que le navigateur utilise pour joindre cette appli.
  const authUrl = env.AUTH_URL || `${req.protocol}://${req.hostname}:${env.AUTH_PORT}`;
  const config: AppConfig = {
    authUrl,
    authLoginUrl: env.AUTH_LOGIN_URL || `${authUrl}/login`,
    portalUrl: env.PORTAL_URL || authUrl,
    lanHost: lanHost(),
  };
  res.json(config);
});

router.use('/auth', authRoutes);
router.use('/families', familyRoutes);
router.use('/families/:familyId/calendar', calendarRoutes);
router.use('/families/:familyId/lists', listRoutes);
router.use('/families/:familyId/messages', messageRoutes);
router.use('/families/:familyId/media', mediaRoutes);
router.use('/families/:familyId/location', locationRoutes);
router.use('/families/:familyId/budget', budgetRoutes);
router.use('/families/:familyId/meals', mealRoutes);
router.use('/google', googleRoutes);
router.use('/chat',   chatRoutes);

export default router;
