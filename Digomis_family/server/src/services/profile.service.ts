import { prisma } from '../config/db.js';
import type { User } from '../generated/prisma/client.js';
import type { DigomisIdentity } from '../utils/digomis-token.js';

/**
 * Profil familial d'un compte Digomis : créé à la première visite, puis tenu
 * à jour (nom, email) d'après le jeton. L'identifiant est celui du compte
 * Digomis ; on ne rapproche JAMAIS deux comptes par leur email, sinon recréer
 * un compte avec l'adresse d'un autre suffirait à récupérer ses données.
 */
export async function ensureProfile(identity: DigomisIdentity): Promise<User> {
  const { id, email, firstName, lastName } = identity;
  const user = await prisma.user.findUnique({ where: { id } });
  if (user && user.email === email && user.firstName === firstName && user.lastName === lastName) return user;

  if (!user) {
    // Au premier chargement, le client envoie plusieurs requêtes à la fois :
    // skipDuplicates évite que la seconde échoue.
    await prisma.user.createMany({ data: [{ id, email, firstName, lastName }], skipDuplicates: true });
  }
  return prisma.user.update({ where: { id }, data: { email, firstName, lastName } });
}
