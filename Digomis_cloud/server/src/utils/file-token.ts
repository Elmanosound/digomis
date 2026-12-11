import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';

// Les balises <img>/<video> et les téléchargements ne peuvent pas envoyer
// d'en-tête Authorization : on utilise un jeton de fichiers (12 h) lié à
// l'utilisateur, passé dans l'URL (?t=…). Il ne donne accès qu'à ses espaces.

const secret = new TextEncoder().encode(env.FILE_SECRET || crypto.randomBytes(32).toString('hex'));

export async function signFileToken(userId: string): Promise<string> {
  return new SignJWT({ scope: 'files' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(secret);
}

export async function verifyFileToken(token: unknown): Promise<string | null> {
  if (typeof token !== 'string' || !token) return null;
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    return payload.scope === 'files' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Jeton de lien public : aléatoire, non devinable. */
export const newShareToken = () => crypto.randomBytes(18).toString('base64url');
