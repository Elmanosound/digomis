import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from './env.js';
import { logger } from './logger.js';

const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 300_000,
});

export const prisma = new PrismaClient({
  adapter,
  log: env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});

export async function connectDB() {
  try {
    // Avec un adapter, $connect() est paresseux : une vraie requête garantit
    // qu'on s'arrête tout de suite si la base est injoignable.
    await prisma.$queryRaw`SELECT 1`;
    logger.info('PostgreSQL connecté');
  } catch (err) {
    logger.error({ err }, 'Connexion PostgreSQL impossible');
    process.exit(1);
  }
}

export async function disconnectDB() {
  await prisma.$disconnect();
}
