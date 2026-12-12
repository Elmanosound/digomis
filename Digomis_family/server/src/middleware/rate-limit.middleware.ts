import rateLimit from 'express-rate-limit';

// Filet de sécurité sur toute l'API. La connexion est protégée contre la force
// brute par Digomis Auth ; ici on évite seulement les boucles folles. La limite
// est par adresse IP : elle doit rester large pour l'appli de bureau ouverte en
// permanence et plusieurs personnes derrière la même adresse.
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { status: 429, message: 'Trop de requêtes. Réessayez plus tard.' },
});
