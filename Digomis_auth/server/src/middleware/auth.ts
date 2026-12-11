import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken, type AccessClaims } from '../utils/tokens.js';
import { forbidden, unauthorized } from '../utils/errors.js';

declare global {
  namespace Express {
    interface Request {
      auth?: AccessClaims;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized('Jeton manquant'));
  try {
    req.auth = await verifyAccessToken(header.slice(7));
    next();
  } catch {
    next(unauthorized('Jeton invalide ou expiré'));
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.auth?.role !== 'admin') return next(forbidden('Réservé aux administrateurs'));
  next();
}
