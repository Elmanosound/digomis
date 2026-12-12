# syntax=docker/dockerfile:1.7
# ============================================================
#  Digomis Videoclub — image multi-étapes (API + client React)
#  Construite depuis le docker-compose.yml racine du NAS.
# ============================================================

FROM node:24-alpine AS base
WORKDIR /app
# ffmpeg : conversion à la volée des vidéos que le navigateur ne lit pas.
RUN apk add --no-cache openssl tini wget ffmpeg

# ─── Dépendances ────────────────────────────────────────────
FROM base AS deps
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN --mount=type=cache,target=/root/.npm npm ci --workspaces --include-workspace-root

# ─── Build ──────────────────────────────────────────────────
FROM deps AS build
COPY . .
RUN npm run build -w server && npm run build -w client

# ─── Image finale ───────────────────────────────────────────
FROM base AS runtime
ENV NODE_ENV=production PORT=4100 DATA_DIR=/app/server/data MEDIA_ROOTS=/media
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/shared ./shared
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/prisma ./server/prisma
COPY --from=build /app/server/prisma.config.ts ./server/prisma.config.ts
COPY --from=build /app/client/dist ./client/dist

# Cache des affiches TMDB.
RUN mkdir -p /app/server/data
VOLUME ["/app/server/data"]

WORKDIR /app/server
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:4100/health || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sh", "-c", "npx --no prisma migrate deploy && exec node dist/index.js"]
