import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env, tmdbEnabled } from './config/env.js';
import { logger } from './config/logger.js';
import { startScan } from './services/scanner.js';
import { detectTools, stopAllJobs } from './services/ffmpeg.js';

async function start() {
  await connectDB();
  await detectTools();

  const server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV, auth: env.AUTH_INTERNAL_URL, tmdb: tmdbEnabled },
      'Digomis Videoclub démarré',
    );
  });

  // Rescan périodique : détecte les films ajoutés / supprimés sur le NAS.
  if (env.SCAN_INTERVAL_HOURS > 0) {
    setInterval(() => startScan(), env.SCAN_INTERVAL_HOURS * 3600 * 1000).unref();
    logger.info(`Scan automatique toutes les ${env.SCAN_INTERVAL_HOURS} h`);
  }

  const shutdown = async () => {
    logger.info('Arrêt…');
    stopAllJobs();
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
