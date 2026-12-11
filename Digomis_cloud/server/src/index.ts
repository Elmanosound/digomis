import fs from 'fs/promises';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { purgeOldTrash } from './services/storage.js';

async function start() {
  await connectDB();
  await fs.mkdir(env.STORAGE_DIR, { recursive: true });

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV, storage: env.STORAGE_DIR, auth: env.AUTH_INTERNAL_URL }, 'Digomis Cloud démarré');
  });
  // Node coupe par défaut une requête après 5 min : trop court pour envoyer
  // ou télécharger un fichier de plusieurs Go. On lève cette limite.
  server.requestTimeout = 0;
  server.timeout = 0;

  // Corbeille : nettoyage au démarrage puis chaque jour.
  const purge = () => purgeOldTrash().catch((err) => logger.error({ err }, 'Purge de la corbeille impossible'));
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
