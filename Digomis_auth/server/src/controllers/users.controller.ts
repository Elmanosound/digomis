import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/db.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { passwordSchema, publicUser } from './auth.controller.js';

// Gestion des comptes par un administrateur (portail Digomis).

const roleSchema = z.enum(['admin', 'member', 'child']);

const createSchema = z.object({
  email: z.email('Email invalide').transform((s) => s.toLowerCase().trim()),
  password: passwordSchema,
  firstName: z.string().trim().min(1, 'Prénom requis').max(80),
  lastName: z.string().trim().max(80).default(''),
  role: roleSchema.default('member'),
});

const updateSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().max(80).optional(),
  role: roleSchema.optional(),
  password: passwordSchema.optional(),
});

export async function listUsers(_req: Request, res: Response) {
  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
  res.json({ users: users.map(publicUser) });
}

export async function createUser(req: Request, res: Response) {
  const data = createSchema.parse(req.body);
  if (await prisma.user.findUnique({ where: { email: data.email } })) {
    throw conflict('Un compte existe déjà avec cet email');
  }
  const user = await prisma.user.create({
    data: {
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      role: data.role,
      passwordHash: await bcrypt.hash(data.password, 12),
    },
  });
  res.status(201).json({ user: publicUser(user) });
}

export async function updateUser(req: Request<{ id: string }>, res: Response) {
  const data = updateSchema.parse(req.body);
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) throw notFound('Utilisateur introuvable');

  if (data.role && data.role !== 'admin' && target.role === 'admin') {
    const admins = await prisma.user.count({ where: { role: 'admin' } });
    if (admins <= 1) throw badRequest('Il doit rester au moins un administrateur');
  }

  const user = await prisma.user.update({
    where: { id: target.id },
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      role: data.role,
      passwordHash: data.password ? await bcrypt.hash(data.password, 12) : undefined,
    },
  });
  // Nouveau mot de passe : on déconnecte tous ses appareils.
  if (data.password) await prisma.session.deleteMany({ where: { userId: user.id } });
  res.json({ user: publicUser(user) });
}

export async function deleteUser(req: Request<{ id: string }>, res: Response) {
  if (req.params.id === req.auth!.sub) throw badRequest('Vous ne pouvez pas supprimer votre propre compte');
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) throw notFound('Utilisateur introuvable');
  await prisma.user.delete({ where: { id: target.id } });
  res.status(204).end();
}
