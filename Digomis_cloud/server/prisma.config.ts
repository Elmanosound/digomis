// Configuration de la CLI Prisma (generate, migrate, studio…). Jamais chargée par l'appli.
// Prisma 7 ne lit plus le .env tout seul, d'où l'import explicite de dotenv.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // process.env (et non env()) pour que `prisma generate` marche sans base,
    // par exemple pendant le build Docker.
    url: process.env.DATABASE_URL ?? '',
  },
});
