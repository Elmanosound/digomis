import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/db.js';

export function getMe(req: Request, res: Response) {
  res.json({ user: req.user });
}

// Nom, email et mot de passe se modifient dans le portail Digomis.
export async function updateProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await prisma.user.update({ where: { id: req.user!.id }, data: { phone: req.body.phone || null } });
    res.json({ user });
  } catch (error) {
    next(error);
  }
}
