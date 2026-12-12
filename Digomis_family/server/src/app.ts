import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import routes from './routes/index.js';
import { errorHandler } from './middleware/error.middleware.js';
import { idAliasMiddleware } from './middleware/id-alias.middleware.js';
import { globalLimiter } from './middleware/rate-limit.middleware.js';
import { logger } from './config/logger.js';
import { env } from './config/env.js';

// ESM-safe __dirname replacement
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Trust the first reverse-proxy hop (Caddy) so rate-limiters and
// IP-based logic see the real client IP from X-Forwarded-For,
// not the Docker gateway address.
app.set('trust proxy', 1);

// Middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
    // Pas de HSTS : le même nom sert aussi en HTTP, sur les ports locaux.
    strictTransportSecurity: false,
  }),
);
// En production, le client est servi par ce serveur : aucune autre origine n'est admise.
app.use(cors({ origin: env.CLIENT_URL || false }));

// Structured JSON HTTP logging via Pino.
// Health-check requests are silenced — they're noisy and uninteresting.
// 5xx → error, 4xx → warn, 2xx/3xx → info.
app.use(
  pinoHttp({
    logger,
    autoLogging: { ignore: (req) => req.url === '/health' },
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    // Keep request logs lean — full headers are rarely useful and
    // may expose sensitive values even with redaction.
    serializers: {
      req: (req) => ({
        method:        req.method,
        url:           req.url,
        remoteAddress: req.remoteAddress,
      }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  }),
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Alias Prisma's `id` → `_id` on every JSON response so the shared client
// types (which historically use `_id`) keep working. Must come before routes.
app.use(idAliasMiddleware);

// Serve uploaded files statically.
// In production the compiled file is at /app/server/dist/app.js, so uploads
// sit at /app/server/uploads (next to the compiled tree).
const uploadsDir = path.resolve(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

// API routes — global rate-limiter applied first as a safety net.
app.use('/api/v1', globalLimiter, routes);

// Health check (used by Cloud Run / docker healthcheck)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'digomis-family', timestamp: new Date().toISOString() });
});

// ─── Production: serve the built React client ─────────────────────
// In production, the compiled app file lives at <root>/server/dist/app.js.
//   - Docker: the Dockerfile copies the built client to /app/client.
//   - Native install (NAS script): the built client stays in <root>/client/dist,
//     while <root>/client/index.html is the unbuilt Vite source page.
// In development, the Vite dev server handles the client on port 5173,
// so this block is skipped.
if (env.NODE_ENV === 'production') {
  // Allow explicit override, otherwise derive from __dirname so we work
  // regardless of cwd. Prefer client/dist so a native install never serves
  // the Vite source index.html (which renders a blank page).
  const rootClient = path.resolve(__dirname, '..', '..', 'client');
  const builtClient = path.join(rootClient, 'dist');
  const clientDist =
    env.CLIENT_DIST_PATH ??
    (fs.existsSync(path.join(builtClient, 'index.html')) ? builtClient : rootClient);

  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    logger.info({ clientDist }, '[app] Serving static client');
    app.use(express.static(clientDist));
    // SPA fallback: serve index.html for any non-API route so React Router works.
    app.get(/^(?!\/(api|uploads|health)).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  } else {
    logger.warn(
      { clientDist },
      '[app] Client index.html not found — serving API only. Set CLIENT_DIST_PATH to override.',
    );
  }
}

// Error handling (must be last)
app.use(errorHandler);

export default app;
