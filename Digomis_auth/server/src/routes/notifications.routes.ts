import crypto from 'crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound, unauthorized } from '../utils/errors.js';
import { TOPICS, isTopic, pushPublicKey, sendNotice, wants, type Prefs } from '../services/push.js';

const router = Router();

// ── Pour l'utilisateur (portail) ─────────────────────────────
router.get('/notifications/key', (_req, res) => {
  res.json({ publicKey: pushPublicKey() });
});

const enabledTopics = () => TOPICS.filter((t) => env.APPS_ENABLED.includes(t.app) || Boolean(env.APPS[t.app].url));

router.get('/notifications/settings', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.auth!.sub }, select: { notifyPrefs: true } });
  const devices = await prisma.pushSubscription.count({ where: { userId: req.auth!.sub } });
  res.json({
    devices,
    topics: enabledTopics().map((t) => ({ id: t.id, app: t.app, label: t.label, enabled: wants(user?.notifyPrefs, t.id) })),
  });
});

router.put('/notifications/settings', requireAuth, async (req, res) => {
  const { topic, enabled } = z.object({ topic: z.string().refine(isTopic, 'Sujet inconnu'), enabled: z.boolean() }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.auth!.sub }, select: { notifyPrefs: true } });
  if (!user) throw notFound('Utilisateur introuvable');
  const prefs: Prefs = { ...(user.notifyPrefs as Prefs | null), [topic]: enabled };
  await prisma.user.update({ where: { id: req.auth!.sub }, data: { notifyPrefs: prefs } });
  res.status(204).end();
});

/** Adresse du portail vue par l'appareil : les liens des notifications partent de là. */
function portalOrigin(req: Request): string {
  const origin = req.headers.origin;
  if (origin && /^https?:\/\//.test(origin)) return origin;
  return `${req.protocol}://${req.get('host')}`;
}

const subscriptionSchema = z.object({
  endpoint: z.url().max(2000).refine((u) => u.startsWith('https://'), 'Adresse de notification invalide'),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

router.post('/notifications/subscribe', requireAuth, async (req, res) => {
  const { endpoint, keys } = subscriptionSchema.parse(req.body);
  const data = {
    userId: req.auth!.sub,
    p256dh: keys.p256dh,
    auth: keys.auth,
    origin: portalOrigin(req),
    userAgent: req.headers['user-agent']?.slice(0, 300),
  };
  // Même appareil, autre compte : l'abonnement change de propriétaire.
  await prisma.pushSubscription.upsert({ where: { endpoint }, update: data, create: { ...data, endpoint } });
  res.status(204).end();
});

router.post('/notifications/unsubscribe', requireAuth, async (req, res) => {
  const { endpoint } = z.object({ endpoint: z.string().max(2000) }).parse(req.body);
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: req.auth!.sub } });
  res.status(204).end();
});

router.post('/notifications/test', requireAuth, async (req, res) => {
  const sent = await sendNotice([req.auth!.sub], {
    topic: 'test',
    title: 'Digomis',
    body: 'Les notifications marchent sur cet appareil.',
    app: null,
    path: '/account',
    tag: 'digomis-test',
  });
  if (!sent) throw badRequest('Aucun appareil n’a pu être joint : réactivez les notifications sur ce téléphone');
  res.json({ sent });
});

// ── Pour les autres applis Digomis (même machine) ────────────
function checkSecret(req: Request) {
  const given = Buffer.from(String(req.headers['x-digomis-secret'] ?? ''));
  const expected = Buffer.from(env.NOTIFY_SECRET);
  if (!env.NOTIFY_SECRET || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    throw unauthorized('Secret de notification invalide');
  }
}

const noticeSchema = z.object({
  topic: z.string().refine(isTopic, 'Sujet inconnu'),
  userIds: z.array(z.uuid()).max(5000).optional(),
  /** Tous les comptes (nouveau film…). */
  everyone: z.boolean().optional(),
  /** Pas aux comptes enfants (contenu qu'ils n'ont pas le droit de voir). */
  exceptChildren: z.boolean().optional(),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().max(400),
  path: z.string().startsWith('/').max(500),
  tag: z.string().max(100).optional(),
});

router.post('/internal/notify', async (req, res) => {
  checkSecret(req);
  const n = noticeSchema.parse(req.body);
  const users = await prisma.user.findMany({
    where: {
      ...(n.everyone ? {} : { id: { in: n.userIds ?? [] } }),
      ...(n.exceptChildren ? { role: { not: 'child' } } : {}),
    },
    select: { id: true },
  });
  const topic = TOPICS.find((t) => t.id === n.topic)!;
  // L'appli n'attend pas : un service de notification lent ne doit pas la ralentir.
  res.status(202).json({ users: users.length });
  sendNotice(users.map((u) => u.id), { topic: topic.id, title: n.title, body: n.body, app: topic.app, path: n.path, tag: n.tag })
    .catch((err) => logger.error({ err }, 'Envoi des notifications impossible'));
});

export default router;
