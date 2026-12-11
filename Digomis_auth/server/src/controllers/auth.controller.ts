import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../utils/errors.js';
import { hashSessionToken, newSessionToken, signAccessToken } from '../utils/tokens.js';
import type { User } from '../generated/prisma/client.js';

export const SESSION_COOKIE = 'digomis_session';
const COOKIE_PATH = '/api/v1/auth';

export const passwordSchema = z
  .string()
  .min(8, 'Le mot de passe doit faire au moins 8 caractères')
  .max(200);

const registerSchema = z.object({
  email: z.email('Email invalide').transform((s) => s.toLowerCase().trim()),
  password: passwordSchema,
  firstName: z.string().trim().min(1, 'Prénom requis').max(80),
  lastName: z.string().trim().max(80).default(''),
});

const loginSchema = z.object({
  email: z.string().transform((s) => s.toLowerCase().trim()),
  password: z.string().min(1),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

export function publicUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    role: u.role,
    createdAt: u.createdAt,
  };
}

function sessionExpiry() {
  return new Date(Date.now() + env.SESSION_DAYS * 24 * 3600 * 1000);
}

function setSessionCookie(res: Response, raw: string) {
  res.cookie(SESSION_COOKIE, raw, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    // "lax" suffit : toutes les applis Digomis sont sur le même site
    // (même hôte ou même domaine), le cookie leur est donc envoyé.
    sameSite: 'lax',
    path: COOKIE_PATH,
    maxAge: env.SESSION_DAYS * 24 * 3600 * 1000,
  });
}

function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: COOKIE_PATH });
}

async function openSession(req: Request, res: Response, user: User) {
  const { raw, hash } = newSessionToken();
  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: hash,
      userAgent: req.headers['user-agent']?.slice(0, 300),
      expiresAt: sessionExpiry(),
    },
  });
  setSessionCookie(res, raw);
  return { accessToken: await signAccessToken(user), user: publicUser(user) };
}

async function registrationOpen() {
  if (env.REGISTRATION === 'open') return true;
  return (await prisma.user.count()) === 0;
}

// GET /auth/status — public : utile à la page de connexion.
export async function status(_req: Request, res: Response) {
  const userCount = await prisma.user.count();
  res.json({
    hasUsers: userCount > 0,
    registrationOpen: env.REGISTRATION === 'open' || userCount === 0,
    allowedRedirectOrigins: env.ALLOWED_ORIGINS,
  });
}

export async function register(req: Request, res: Response) {
  if (!(await registrationOpen())) {
    throw forbidden('Les inscriptions sont fermées. Demandez un compte à un administrateur.');
  }
  const data = registerSchema.parse(req.body);
  if (await prisma.user.findUnique({ where: { email: data.email } })) {
    throw conflict('Un compte existe déjà avec cet email');
  }
  // Le tout premier compte devient administrateur.
  const isFirst = (await prisma.user.count()) === 0;
  const user = await prisma.user.create({
    data: {
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      passwordHash: await bcrypt.hash(data.password, 12),
      role: isFirst ? 'admin' : 'member',
    },
  });
  res.status(201).json(await openSession(req, res, user));
}

export async function login(req: Request, res: Response) {
  const { email, password } = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw unauthorized('Email ou mot de passe incorrect');
  }
  res.json(await openSession(req, res, user));
}

// POST /auth/refresh — appelé par chaque appli Digomis (avec le cookie)
// pour obtenir un jeton d'accès frais. La session glisse : son expiration
// est repoussée à chaque appel.
export async function refresh(req: Request, res: Response) {
  const raw: string | undefined = req.cookies?.[SESSION_COOKIE];
  if (!raw) throw unauthorized('Aucune session');

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(raw) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) {
    if (session) await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    clearSessionCookie(res);
    throw unauthorized('Session expirée');
  }

  await prisma.session.update({
    where: { id: session.id },
    data: { lastUsedAt: new Date(), expiresAt: sessionExpiry() },
  });
  setSessionCookie(res, raw);
  res.json({ accessToken: await signAccessToken(session.user), user: publicUser(session.user) });
}

export async function logout(req: Request, res: Response) {
  const raw: string | undefined = req.cookies?.[SESSION_COOKIE];
  if (raw) {
    await prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(raw) } });
  }
  clearSessionCookie(res);
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
  if (!user) throw notFound('Utilisateur introuvable');
  res.json({ user: publicUser(user) });
}

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
  if (!user) throw notFound('Utilisateur introuvable');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw badRequest('Mot de passe actuel incorrect');
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, 12) },
  });
  res.status(204).end();
}
