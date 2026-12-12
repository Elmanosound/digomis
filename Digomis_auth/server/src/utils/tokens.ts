import crypto from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';
import { getKeys, SIGNING_ALG } from '../config/keys.js';

export interface TokenUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

/** Contenu d'un jeton d'accès Digomis, lu par toutes les applis. */
export interface AccessClaims {
  sub: string;
  email: string;
  name: string;
  given_name: string;
  family_name: string;
  role: string;
}

export async function signAccessToken(user: TokenUser): Promise<string> {
  const { privateKey, kid } = getKeys();
  return new SignJWT({
    email: user.email,
    name: `${user.firstName} ${user.lastName}`.trim(),
    given_name: user.firstName,
    family_name: user.lastName,
    role: user.role,
  })
    .setProtectedHeader({ alg: SIGNING_ALG, kid })
    .setSubject(user.id)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(env.ACCESS_TOKEN_TTL)
    .sign(privateKey);
}

export async function verifyAccessToken(token: string): Promise<AccessClaims> {
  const { publicKey } = getKeys();
  const { payload } = await jwtVerify(token, publicKey, {
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    algorithms: [SIGNING_ALG],
  });
  return payload as unknown as AccessClaims;
}

/** Jeton de session opaque : la valeur brute part dans le cookie, l'empreinte en base. */
export function newSessionToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(48).toString('base64url');
  return { raw, hash: hashSessionToken(raw) };
}

export function hashSessionToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}
