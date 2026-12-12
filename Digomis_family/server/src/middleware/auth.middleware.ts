import { Request, Response, NextFunction } from 'express';
import type { User } from '../generated/prisma/client.js';
import { verifyDigomisToken, type DigomisIdentity } from '../utils/digomis-token.js';
import { ensureProfile } from '../services/profile.service.js';
import { UnauthorizedError } from '../utils/errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export async function protect(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(new UnauthorizedError('No token provided'));

  let identity: DigomisIdentity;
  try {
    identity = await verifyDigomisToken(header.slice(7));
  } catch {
    return next(new UnauthorizedError('Invalid token'));
  }

  // Hors du try : une panne de base de données est une erreur 500, pas un
  // jeton refusé (le client relancerait la connexion en boucle).
  try {
    req.user = await ensureProfile(identity);
    next();
  } catch (error) {
    next(error);
  }
}
