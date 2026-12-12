import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../config/env.js';

// Les jetons sont émis par Digomis Auth et signés avec sa clé privée.
// On les vérifie ici avec sa clé publique (JWKS), mise en cache par jose :
// aucun secret partagé entre les applications.
const jwks = createRemoteJWKSet(new URL('/.well-known/jwks.json', env.AUTH_INTERNAL_URL), {
  cooldownDuration: 30_000,
  cacheMaxAge: 10 * 60_000,
});

export interface DigomisIdentity {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export async function verifyDigomisToken(token: string): Promise<DigomisIdentity> {
  const { payload } = await jwtVerify(token, jwks, {
    issuer: 'digomis-auth',
    audience: 'digomis',
    algorithms: ['RS256'],
  });
  if (!payload.sub) throw new Error('Jeton sans identifiant');

  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const name = text(payload.name);
  const space = name.indexOf(' ');
  // given_name / family_name : ajoutés par Digomis Auth 0.2 ; sinon on découpe le nom complet.
  const hasParts = typeof payload.given_name === 'string';
  return {
    id: payload.sub,
    email: text(payload.email),
    firstName: hasParts ? text(payload.given_name) : space > 0 ? name.slice(0, space) : name,
    lastName: hasParts ? text(payload.family_name) : space > 0 ? name.slice(space + 1).trim() : '',
  };
}
