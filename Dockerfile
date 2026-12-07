# syntax=docker/dockerfile:1

# Stage 1: Build frontend assets, bundle backend server, and compile native production deps
FROM node:22-alpine AS builder
WORKDIR /app

# Install build tools required if better-sqlite3 needs native compilation on Alpine musl
RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json vite.config.ts index.html server.ts ./
COPY src ./src
COPY server ./server
COPY public ./public

# Build client assets (dist/) and bundle server entrypoint (build/server.mjs) before npm start
RUN npm run build && npm run build:server

# Prune devDependencies so runner copies the exact same compiled production node_modules
RUN npm prune --omit=dev && npm cache clean --force

# Stage 2: Minimal non-root runtime image
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV TRUST_PROXY=1
ENV DATABASE_PATH=/app/data/venturepilot.db

RUN addgroup -g 1001 -S venturepilot && \
    adduser -S venturepilot -u 1001 -G venturepilot && \
    mkdir -p /app/data /app/backups && \
    chown -R venturepilot:venturepilot /app

COPY --from=builder --chown=venturepilot:venturepilot /app/node_modules ./node_modules
COPY --from=builder --chown=venturepilot:venturepilot /app/dist ./dist
COPY --from=builder --chown=venturepilot:venturepilot /app/build ./build
COPY --from=builder --chown=venturepilot:venturepilot /app/package.json ./package.json
COPY --chown=venturepilot:venturepilot scripts/backup-db.mjs scripts/restore-db.mjs ./scripts/

USER venturepilot

EXPOSE 3000

VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/v1/health/ready').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "run", "start"]
