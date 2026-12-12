import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from './env.js';
import { logger } from './logger.js';

// Prisma 7 talks to PostgreSQL through the node-postgres driver adapter
// (no more Rust query engine). Timeouts are set to match Prisma 6 defaults:
// pg's own defaults are "no connect timeout" and a 10 s idle timeout.
const adapter = new PrismaPg({
  connectionString:        env.DATABASE_URL,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis:       300_000,
});

export const prisma = new PrismaClient({
  adapter,
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});

export async function connectDB() {
  try {
    await prisma.$connect();
    // With a driver adapter $connect() is lazy and succeeds even when the
    // database is unreachable — run a real query to keep the fail-fast startup.
    await prisma.$queryRaw`SELECT 1`;
    logger.info('PostgreSQL connected');
  } catch (error) {
    logger.error({ err: error }, 'PostgreSQL connection error');
    process.exit(1);
  }
}

export async function disconnectDB() {
  await prisma.$disconnect();
}
