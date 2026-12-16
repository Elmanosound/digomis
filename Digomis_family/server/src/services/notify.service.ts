// Nouvelles envoyées aux téléphones, par l'intermédiaire de Digomis Auth
// (Digomis_auth/server/src/routes/notifications.routes.ts).
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

async function notify(notice: { topic: 'family.messages' | 'family.events'; userIds: string[]; title: string; body: string; path: string; tag: string }) {
  if (!env.NOTIFY_SECRET || !notice.userIds.length) return;
  try {
    const res = await fetch(`${env.AUTH_INTERNAL_URL}/api/v1/internal/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Digomis-Secret': env.NOTIFY_SECRET },
      body: JSON.stringify(notice),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) logger.warn({ status: res.status }, 'Notification refusée par Digomis Auth');
  } catch (err) {
    logger.warn({ err }, 'Digomis Auth injoignable : notification non envoyée');
  }
}

// ── Qui a la discussion d'un groupe sous les yeux (inutile de le prévenir) ──
const viewers = new Map<string, { userId: string; familyId: string }>();

export function setViewing(socketId: string, userId: string, familyId: string | null) {
  if (familyId) viewers.set(socketId, { userId, familyId });
  else viewers.delete(socketId);
}

const isViewing = (familyId: string, userId: string) =>
  [...viewers.values()].some((v) => v.userId === userId && v.familyId === familyId);

export const shorten = (text: string, max = 180) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Nouveau message : aux autres membres du groupe, sauf s'ils sont déjà dans la discussion. */
export async function announceMessage(message: { familyId: string; senderId: string; type: string; content: string | null }) {
  const [family, sender, members] = await Promise.all([
    prisma.family.findUnique({ where: { id: message.familyId }, select: { name: true } }),
    prisma.user.findUnique({ where: { id: message.senderId }, select: { firstName: true } }),
    prisma.familyMember.findMany({ where: { familyId: message.familyId, userId: { not: message.senderId } }, select: { userId: true } }),
  ]);
  const text = message.content?.trim() || (message.type === 'image' ? 'Photo' : message.type === 'video' ? 'Vidéo' : 'Nouveau message');
  await notify({
    topic: 'family.messages',
    userIds: members.map((m) => m.userId).filter((id) => !isViewing(message.familyId, id)),
    title: `${sender?.firstName ?? 'Message'} · ${family?.name ?? 'Family'}`,
    body: shorten(text),
    path: '/chat',
    tag: `family-chat-${message.familyId}`,
  });
}

/** Date lisible d'un événement : « sam. 20 déc., 18:30 ». */
export function eventDate(start: Date, allDay: boolean): string {
  return start.toLocaleString('fr-FR', allDay
    ? { weekday: 'short', day: 'numeric', month: 'short' }
    : { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Nouvel événement : aux personnes invitées, sauf son auteur. */
export async function announceEvent(event: { id: string; title: string; startDate: Date; allDay: boolean; createdById: string; familyId: string }, assignedTo: string[]) {
  const [author, members] = await Promise.all([
    prisma.user.findUnique({ where: { id: event.createdById }, select: { firstName: true } }),
    // Seulement des membres du groupe, quoi qu'ait envoyé le navigateur.
    prisma.familyMember.findMany({ where: { familyId: event.familyId, userId: { in: assignedTo, not: event.createdById } }, select: { userId: true } }),
  ]);
  await notify({
    topic: 'family.events',
    userIds: members.map((m) => m.userId),
    title: `${author?.firstName ?? 'Agenda'} vous invite`,
    body: shorten(`${event.title} · ${eventDate(event.startDate, event.allDay)}`),
    path: '/calendar',
    tag: `family-event-${event.id}`,
  });
}
