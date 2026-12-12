// Prisma CLI configuration (Prisma 7+).
// Loaded by the Prisma CLI only (generate, migrate, studio…), never by the app.
// Prisma 7 no longer reads .env on its own, hence the explicit dotenv import.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Plain process.env (not env()) so `prisma generate` also works without a
    // database URL, e.g. during the Docker build stage.
    url: process.env.DATABASE_URL ?? '',
  },
});
