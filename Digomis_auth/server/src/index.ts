import app from './app.js';
import { connectDB, disconnectDB, prisma } from './config/db.js';
import { loadKeys } from './config/keys.js';
import { loadPushKeys } from './services/push.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

async function start() {
  await connectDB();
  await loadKeys();
  await loadPushKeys();

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Digomis Auth démarré');
  });

  // Ménage quotidien des sessions expirées.
  const purge = () =>
    prisma.session
      .deleteMany({ where: { expiresAt: { lt: new Date() } } })
      .then(({ count }) => count && logger.info({ count }, 'Sessions expirées supprimées'))
      .catch((err) => logger.error({ err }, 'Purge des sessions impossible'));
  purge();
  setInterval(purge, 24 * 3600 * 1000).unref();

  const shutdown = async () => {
    logger.info('Arrêt…');
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  logger.error({ err }, 'Démarrage impossible');
  process.exit(1);
});
