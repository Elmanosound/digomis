import fs from 'fs/promises';
import path from 'path';
import {
  calculateJwkThumbprint,
  exportJWK,
  exportPKCS8,
  exportSPKI,
  generateKeyPair,
  importPKCS8,
  importSPKI,
  type CryptoKey,
  type JWK,
} from 'jose';
import { env } from './env.js';
import { logger } from './logger.js';

// Les jetons d'accès sont signés en RS256 : seule l'auth détient la clé privée,
// les autres applis vérifient avec la clé publique publiée en JWKS.

const ALG = 'RS256';

interface KeySet {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  publicJwk: JWK;
  kid: string;
}

let keys: KeySet | null = null;

export async function loadKeys(): Promise<void> {
  const privPath = path.join(env.KEYS_DIR, 'private.pem');
  const pubPath = path.join(env.KEYS_DIR, 'public.pem');

  let privPem: string;
  let pubPem: string;

  try {
    privPem = await fs.readFile(privPath, 'utf8');
    pubPem = await fs.readFile(pubPath, 'utf8');
  } catch {
    logger.warn({ dir: env.KEYS_DIR }, 'Aucune clé trouvée : génération d’une nouvelle paire RSA');
    const pair = await generateKeyPair(ALG, { modulusLength: 2048, extractable: true });
    privPem = await exportPKCS8(pair.privateKey);
    pubPem = await exportSPKI(pair.publicKey);
    await fs.mkdir(env.KEYS_DIR, { recursive: true });
    await fs.writeFile(privPath, privPem, { mode: 0o600 });
    await fs.writeFile(pubPath, pubPem);
  }

  const privateKey = await importPKCS8(privPem, ALG);
  const publicKey = await importSPKI(pubPem, ALG, { extractable: true });
  const jwk = await exportJWK(publicKey);
  const kid = await calculateJwkThumbprint(jwk);

  keys = { privateKey, publicKey, kid, publicJwk: { ...jwk, kid, alg: ALG, use: 'sig' } };
  logger.info({ kid }, 'Clés de signature chargées');
}

export function getKeys(): KeySet {
  if (!keys) throw new Error('Clés non chargées : appeler loadKeys() au démarrage');
  return keys;
}

export const SIGNING_ALG = ALG;
