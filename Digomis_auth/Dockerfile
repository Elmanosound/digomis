# syntax=docker/dockerfile:1.7
# ============================================================
#  Digomis Auth — image multi-étapes (API + portail React)
#  Construite depuis le docker-compose.yml racine du NAS.
# ============================================================

FROM node:24-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl tini wget

# ─── Dépendances ────────────────────────────────────────────
FROM base AS deps
COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN --mount=type=cache,target=/root/.npm npm ci --workspaces --include-workspace-root

# ─── Build ──────────────────────────────────────────────────
FROM deps AS build
COPY . .
RUN npm run build -w server && npm run build -w client

# ─── Image finale ───────────────────────────────────────────
FROM base AS runtime
ENV NODE_ENV=production PORT=4000 KEYS_DIR=/app/server/data/keys
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/prisma ./server/prisma
COPY --from=build /app/server/prisma.config.ts ./server/prisma.config.ts
COPY --from=build /app/client/dist ./client/dist

# Clés de signature : à garder dans un volume (les perdre déconnecte tout le monde).
RUN mkdir -p /app/server/data/keys
VOLUME ["/app/server/data"]

WORKDIR /app/server
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:4000/health || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "npx --no prisma migrate deploy && exec node dist/index.js"]
