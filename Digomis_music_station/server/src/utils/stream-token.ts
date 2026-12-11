import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';

// La balise <audio> ne peut pas envoyer d'en-tête Authorization. Le lecteur
// enchaîne beaucoup de morceaux : on lui donne donc un jeton d'écoute valable
// 12 h pour toute la bibliothèque (lecture seule), lié à l'utilisateur.

const secret = new TextEncoder().encode(env.STREAM_SECRET || crypto.randomBytes(32).toString('hex'));

export async function signStreamToken(userId: string): Promise<string> {
  return new SignJWT({ scope: 'stream' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(secret);
}

export async function verifyStreamToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    return payload.scope === 'stream' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}
