// Notifications sur les téléphones (Web Push). Tout passe par le portail : une
// seule autorisation par appareil, et les applis envoient leurs nouvelles ici.
import fs from 'fs/promises';
import path from 'path';
import webpush from 'web-push';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

/** Sujets proposés dans « Mon compte », par appli. */
export const TOPICS = [
  { id: 'videoclub.episodes', app: 'videoclub', label: 'Nouveaux épisodes des séries suivies (dans ma liste, ou déjà commencées)', default: true },
  { id: 'videoclub.movies', app: 'videoclub', label: 'Nouveaux films', default: false },
  { id: 'family.messages', app: 'family', label: 'Messages de mes groupes', default: true },
  { id: 'family.events', app: 'family', label: 'Événements où je suis invité', default: true },
] as const;
export type TopicId = (typeof TOPICS)[number]['id'];
export const isTopic = (id: string): id is TopicId => TOPICS.some((t) => t.id === id);

export type Prefs = Partial<Record<TopicId, boolean>>;
export const wants = (prefs: unknown, topic: TopicId): boolean =>
  (prefs as Prefs | null)?.[topic] ?? TOPICS.find((t) => t.id === topic)!.default;

// ── Clés VAPID (identité du serveur auprès des services de notification) ─
let publicKey = '';

export async function loadPushKeys(): Promise<void> {
  const file = path.join(env.KEYS_DIR, 'vapid.json');
  let keys: { publicKey: string; privateKey: string };
  try {
    keys = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    keys = webpush.generateVAPIDKeys();
    await fs.mkdir(env.KEYS_DIR, { recursive: true });
    await fs.writeFile(file, JSON.stringify(keys), { mode: 0o600 });
    logger.info('Clés de notification créées');
  }
  // Le service d'Apple exige un contact : adresse neutre, rien de personnel.
  webpush.setVapidDetails(env.VAPID_SUBJECT, keys.publicKey, keys.privateKey);
  publicKey = keys.publicKey;
}

export const pushPublicKey = () => publicKey;

/** Adresse d'une appli vue depuis l'appareil : même nom que le portail où il s'est abonné. */
export function appUrl(portalOrigin: string, app: string | null, pathname: string): string {
  const url = new URL(portalOrigin);
  const conf = app ? env.APPS[app as keyof typeof env.APPS] : null;
  if (conf?.url) return new URL(pathname, conf.url).href;
  if (conf) url.port = String(url.protocol === 'https:' ? conf.httpsPort : conf.port);
  return new URL(pathname, url).href;
}

export interface Notice {
  topic: TopicId | 'test';
  title: string;
  body: string;
  /** Appli à ouvrir (null : le portail) et page dans cette appli. */
  app: string | null;
  path: string;
  /** Une notification du même « tag » remplace la précédente. */
  tag?: string;
}

/** Envoie à tous les appareils de ces personnes ; renvoie le nombre d'appareils joints. */
export async function sendNotice(userIds: string[], notice: Notice): Promise<number> {
  const subs = await prisma.pushSubscription.findMany({
    where: { userId: { in: userIds } },
    include: { user: { select: { notifyPrefs: true } } },
  });
  let sent = 0;
  await Promise.all(
    subs
      .filter((s) => notice.topic === 'test' || wants(s.user.notifyPrefs, notice.topic))
      .map(async (s) => {
        const payload = JSON.stringify({ title: notice.title, body: notice.body, tag: notice.tag, url: appUrl(s.origin, notice.app, notice.path) });
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
            TTL: 24 * 3600,
            timeout: 15_000,
          });
          sent++;
          await prisma.pushSubscription.update({ where: { id: s.id }, data: { lastSentAt: new Date() } });
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          // Appareil désabonné, appli désinstallée : on l'oublie.
          if (status === 404 || status === 410) await prisma.pushSubscription.deleteMany({ where: { id: s.id } });
          else logger.warn({ status, body: (err as { body?: string }).body, endpoint: new URL(s.endpoint).host }, 'Notification non envoyée');
        }
      }),
  );
  return sent;
}
