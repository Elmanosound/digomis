import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../config/env.js';
import { forbidden, unauthorized } from '../utils/errors.js';

// Les jetons sont émis par Digomis Auth et signés avec sa clé privée.
// On les vérifie ici avec sa clé publique (JWKS), mise en cache par jose :
// aucun secret partagé entre les applications.
const jwks = createRemoteJWKSet(new URL('/.well-known/jwks.json', env.AUTH_INTERNAL_URL), {
  cooldownDuration: 30_000,
  cacheMaxAge: 10 * 60_000,
});

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  isAdmin: boolean;
  isChild: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function verifyDigomisToken(token: string): Promise<AuthUser> {
  const { payload } = await jwtVerify(token, jwks, {
    issuer: 'digomis-auth',
    audience: 'digomis',
    algorithms: ['RS256'],
  });
  const role = String(payload.role ?? 'member');
  return {
    id: payload.sub!,
    email: String(payload.email ?? ''),
    name: String(payload.name ?? ''),
    role,
    isAdmin: role === 'admin',
    isChild: role === 'child',
  };
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized('Jeton manquant'));
  try {
    req.user = await verifyDigomisToken(header.slice(7));
    next();
  } catch {
    next(unauthorized('Jeton invalide ou expiré'));
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user?.isAdmin) return next(forbidden('Réservé aux administrateurs'));
  next();
}

/**
 * Filtre à mettre dans TOUTE requête de films ou de séries faite pour un utilisateur :
 * un compte enfant ne doit jamais voir, ni lire, ce qui n'est pas autorisé.
 */
export const visibleTo = (user: AuthUser) => (user.isChild ? { kidsAllowed: true } : {});

/**
 * Même filtre à travers des relations : viaMovie(user) pour un film de collection.
 * Sans restriction, rien du tout : Prisma ne trouverait rien avec { movie: {} }.
 */
export const viaMovie = (user: AuthUser) => (user.isChild ? { movie: { kidsAllowed: true } } : {});
export const viaSeries = (user: AuthUser) => (user.isChild ? { series: { kidsAllowed: true } } : {});
