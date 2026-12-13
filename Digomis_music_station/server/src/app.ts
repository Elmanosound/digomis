import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import routes from './routes/index.js';
import { errorHandler } from './middleware/error.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.set('trust proxy', 1);

// Pas de HSTS : le même nom sert aussi en HTTP, sur les ports locaux.
app.use(helmet({ strictTransportSecurity: false, contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(
  pinoHttp({
    logger,
    // Le flux audio génère des dizaines de requêtes Range : on ne les logue pas.
    autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/api/v1/admin/scan/status' || req.url?.startsWith('/api/v1/stream/') === true || req.url?.startsWith('/api/v1/covers/') === true },
    serializers: {
      // Masque le jeton des liens signés dans les logs.
      req: (req) => ({ method: req.method, url: String(req.url).replace(/([?&]t=)[^&]+/, '$1***') }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  }),
);

app.use('/api/v1', routes);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'digomis-music-station', timestamp: new Date().toISOString() });
});

// ── Production : Express sert le client React compilé ────────
if (env.NODE_ENV === 'production') {
  const clientDist = env.CLIENT_DIST_PATH ?? path.resolve(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/(api|health)).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  } else {
    logger.warn({ clientDist }, 'Client compilé introuvable : API seule');
  }
}

app.use(errorHandler);

export default app;
