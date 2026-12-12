import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import routes from './routes/index.js';
import { errorHandler } from './middleware/error.js';
import { getKeys } from './config/keys.js';
import { isTrustedOrigin } from './utils/origins.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.set('trust proxy', 1);

// Pas de HSTS : le même nom sert aussi en HTTP, sur les ports locaux.
app.use(helmet({ strictTransportSecurity: false, contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
// Les applis Digomis appellent /auth/refresh depuis leur propre origine,
// avec le cookie de session : on autorise les applis de la même machine
// (et ALLOWED_ORIGINS), jamais un site tiers.
app.use(
  cors((req, cb) => {
    cb(null, { origin: isTrustedOrigin(req.headers.origin, req as express.Request), credentials: true });
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));
app.use(
  pinoHttp({
    logger,
    autoLogging: { ignore: (req) => req.url === '/health' },
    serializers: {
      req: (req) => ({ method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  }),
);

// Clé publique au format JWKS : les autres applis s'en servent pour vérifier
// les jetons sans jamais connaître la clé privée.
app.get('/.well-known/jwks.json', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ keys: [getKeys().publicJwk] });
});

app.use('/api/v1', routes);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'digomis-auth', timestamp: new Date().toISOString() });
});

// ── Production : Express sert le portail React compilé ───────
if (env.NODE_ENV === 'production') {
  const clientDist = env.CLIENT_DIST_PATH ?? path.resolve(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/(api|health|\.well-known)).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  } else {
    logger.warn({ clientDist }, 'Portail compilé introuvable : API seule');
  }
}

app.use(errorHandler);

export default app;
