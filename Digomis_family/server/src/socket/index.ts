import { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { verifyDigomisToken } from '../utils/digomis-token.js';
import { ensureProfile } from '../services/profile.service.js';
import { prisma } from '../config/db.js';
import { logger } from '../config/logger.js';
import { announceMessage, setViewing } from '../services/notify.service.js';

export function initializeSocket(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL || false,
      methods: ['GET', 'POST'],
    },
  });

  // Auth middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication required'));

      const { id } = await ensureProfile(await verifyDigomisToken(token));
      socket.data.user = await prisma.user.findUniqueOrThrow({
        where: { id },
        include: { familyMembers: { select: { familyId: true } } },
      });
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    logger.info({ userId: user.id }, `User connected: ${user.firstName} ${user.lastName}`);

    // Join all family rooms
    for (const fm of user.familyMembers) {
      socket.join(fm.familyId);
    }

    // Les événements portent un familyId choisi par le client : on vérifie qu'il
    // est bien membre. Rejoint aussi la « salle » d'un groupe créé ou rejoint
    // après la connexion du socket. Une erreur ne doit pas arrêter le serveur.
    const inFamily = async (familyId: unknown, action: (familyId: string) => unknown) => {
      if (typeof familyId !== 'string') return;
      try {
        const member = await prisma.familyMember.findUnique({
          where: { familyId_userId: { familyId, userId: user.id } },
          select: { id: true },
        });
        if (!member) {
          socket.leave(familyId);
          return;
        }
        socket.join(familyId);
        await action(familyId);
      } catch (err) {
        logger.warn({ err, userId: user.id }, 'Événement socket en échec');
      }
    };

    // Chat: send message
    socket.on('chat:send', (data) => inFamily(data?.familyId, async (familyId) => {
      const { content, type, replyTo } = data;
      const message = await prisma.message.create({
        data: {
          familyId,
          senderId: user.id,
          type: type || 'text',
          content,
          replyToId: replyTo,
        },
        include: {
          sender: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
        },
      });
      io.to(familyId).emit('chat:message', { message });
      void announceMessage(message);
    }));

    // Discussion ouverte à l'écran (ou plus) : pas de notification pour ses messages.
    socket.on('chat:viewing', (data) => {
      if (!data?.viewing) return setViewing(socket.id, user.id, null);
      inFamily(data.familyId, (familyId) => setViewing(socket.id, user.id, familyId));
    });

    // Chat: typing
    socket.on('chat:typing', (data) => inFamily(data?.familyId, (familyId) => {
      socket.to(familyId).emit('chat:typing', {
        familyId,
        userId: user.id,
        firstName: user.firstName,
      });
    }));

    // Chat: mark as read
    socket.on('chat:read', (data) => inFamily(data?.familyId, async (familyId) => {
      const { messageId } = data;
      const message = await prisma.message.findFirst({ where: { id: messageId, familyId }, select: { id: true } });
      if (!message) return;
      await prisma.messageReadReceipt.upsert({
        where: { messageId_userId: { messageId, userId: user.id } },
        create: { messageId, userId: user.id },
        update: { readAt: new Date() },
      });
      io.to(familyId).emit('chat:read', {
        messageId,
        userId: user.id,
        readAt: new Date().toISOString(),
      });
    }));

    // Location: update
    socket.on('location:update', (data) => inFamily(data?.familyId, (familyId) => {
      const { lat, lng } = data;
      io.to(familyId).emit('location:updated', {
        userId: user.id,
        coordinates: [lng, lat],
        timestamp: new Date().toISOString(),
      });
    }));

    // List: toggle item
    socket.on('list:item:toggle', (data) => inFamily(data?.familyId, (familyId) => {
      const { listId, itemId } = data;
      io.to(familyId).emit('list:updated', {
        listId,
        itemId,
        action: 'toggled',
      });
    }));

    socket.on('disconnect', () => {
      setViewing(socket.id, user.id, null);
      logger.info({ userId: user.id }, `User disconnected: ${user.firstName}`);
    });
  });

  return io;
}
