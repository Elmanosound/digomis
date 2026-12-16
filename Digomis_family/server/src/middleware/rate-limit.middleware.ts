import rateLimit from 'express-rate-limit';

// Filet de sécurité sur toute l'API. La connexion est protégée contre la force
// brute par Digomis Auth ; ici on évite seulement les boucles folles. La limite
// est par adresse IP : elle doit rester large pour l'appli de bureau ouverte en
// permanence et plusieurs personnes derrière la même adresse.
// Invitations : chacune peut partir par e-mail depuis la boîte de la famille.
export const inviteLimiter = rateLimit({
  windowMs: 24 * 3600 * 1000,
  limit: 30,
  keyGenerator: (req) => (req as { user?: { id: string } }).user?.id ?? 'anonyme',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { status: 429, message: 'Trop d’invitations aujourd’hui. Réessayez demain.' },
});

export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { status: 429, message: 'Trop de requêtes. Réessayez plus tard.' },
});
