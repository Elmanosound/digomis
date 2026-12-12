import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';
import type { MediaKind } from '@digomis-videoclub/shared';

// La balise <video> ne peut pas envoyer d'en-tête Authorization : on lui
// donne une URL signée, valable quelques heures et pour un seul média.

const secret = new TextEncoder().encode(env.STREAM_SECRET || crypto.randomBytes(32).toString('hex'));

export async function signStreamToken(userId: string, kind: MediaKind, id: string): Promise<string> {
  return new SignJWT({ kind, mid: id })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(secret);
}

/** Renvoie l'id de l'utilisateur si le lien est valide pour ce média, sinon null. */
export async function verifyStreamToken(token: string, kind: string, id: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    return payload.kind === kind && payload.mid === id && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}
