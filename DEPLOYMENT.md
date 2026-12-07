# VenturePilot AI — Production Deployment & Hardening Guide

This guide covers containerized deployment, HTTPS reverse proxying, WAL-safe SQLite backups, and the mandatory production pre-flight checklist.

---

## 1. Pre-Flight Checklist (Mandatory Before Launch)

Confirm every item below before starting the server with `NODE_ENV=production`:

- [ ] **Strong, distinct JWT secrets**: Generate `SECRET_KEY` and `REFRESH_SECRET_KEY` (`>= 32` characters each, distinct values, never `CHANGE_ME...`).
  ```bash
  node -e "console.log('SECRET_KEY=' + require('crypto').randomBytes(32).toString('hex')); console.log('REFRESH_SECRET_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
  ```
  *Note: VenturePilot AI automatically refuses to start in `NODE_ENV=production` if either key is missing, shorter than 32 characters, equal to each other, or still a default/example value.*
- [ ] **Disable Demo Mode**: Set `DEMO_MODE="false"` in `.env` so sample citations are never substituted for real research.
- [ ] **Correct Origins & URLs**: Set `APP_URL`, `FRONTEND_URL`, and `CORS_ORIGINS` to your exact HTTPS domain (e.g., `https://app.example.com`).
- [ ] **AI & Research API Keys**: Set valid `GEMINI_API_KEY` and `SONAR_API_KEY` in `.env` or secret manager (never commit `.env` to git).
- [ ] **Reverse Proxy, `TRUST_PROXY`, & HTTPS Active**: Terminate TLS via Caddy ([deploy/Caddyfile](deploy/Caddyfile)) or Nginx ([deploy/nginx.conf](deploy/nginx.conf)) forwarding `X-Forwarded-Proto: https` and `X-Forwarded-Host`. Express defaults `trust proxy` to `1` hop (configurable via `TRUST_PROXY`, e.g., `1` behind a single Nginx/Caddy proxy or `2` behind Cloudflare + Nginx) so `httpOnly` + `Secure` cookies work accurately without allowing rate-limit IP spoofing.
- [ ] **Persistent Volume Mounted**: Mount host `./data` to `/app/data` so `venturepilot.db`, `-wal`, and `-shm` survive container restarts.
- [ ] **Automated Backups Scheduled**: Configure the cron job in Section 4 and verify a test restore.
- [ ] **Health & Readiness Endpoints Verified**:
  - Liveness: `GET /api/v1/health` -> `200 { ok: true, service: "venturepilot-api", phase: "5" }`
  - Readiness: `GET /api/v1/health/ready` -> `200 { ok: true, status: "ready", db: "reachable" }` (returns `503` if SQLite is unreachable; exposes no secrets or file paths).

---

## 2. Build & Deployment

### Option A: Container Deployment (Docker & Docker Compose)

The included [Dockerfile](Dockerfile) builds a multi-stage Node 22 Alpine image that installs native build tools (`python3`, `make`, `g++`) for `better-sqlite3`, runs `npm run build` and `npm run build:server`, prunes dev dependencies (`npm prune --omit=dev`), and runs `npm run start` as non-root user `venturepilot`.

1. **Create and configure `.env`** on the host:
   ```bash
   cp .env.example .env
   # Edit .env with strong SECRET_KEY, REFRESH_SECRET_KEY, GEMINI_API_KEY, SONAR_API_KEY, CORS_ORIGINS, TRUST_PROXY=1, and DEMO_MODE="false"
   ```
2. **Create persistent host directories**:
   ```bash
   mkdir -p data backups
   ```
3. **Build and start the container**:
   ```bash
   docker compose up -d --build
   ```
4. **Verify readiness**:
   ```bash
   curl -fsS http://127.0.0.1:3000/api/v1/health/ready
   ```

### Option B: Direct Node.js Production Start (Without Docker)

Always run both client and server builds before running `npm start` (or run `npm run build:all`):

```bash
npm ci
npm run build
npm run build:server
NODE_ENV=production TRUST_PROXY=1 npm start
```

> **Frontend Chunk Resilience & Client Support**: Workspace routes are code-split with `React.lazy` + `Suspense` inside a top-level `ErrorBoundary` with a clean reload recovery UI if an older client hits stale hashed chunks right after a deploy. The UI supports keyboard navigation (focus-trapped modals, ARIA labels, WCAG AA contrast tokens) and mobile/tablet viewports (`375px`–`768px`, `16px` mobile inputs, `44px` touch targets, scrollable drawers/modals, and snap Kanban boards).

---

## 3. Reverse Proxy & HTTPS Setup

VenturePilot AI binds to `127.0.0.1:3000` in [docker-compose.yml](docker-compose.yml) and configures Express with `app.set('trust proxy', config.trustProxy)` (`TRUST_PROXY` env var, defaulting to `1` hop). Auth cookies in [server/middleware/auth.ts](server/middleware/auth.ts) inspect `req.secure` and `X-Forwarded-Proto` so `Secure` is enabled automatically behind TLS termination.

- **Option A — Caddy (Recommended, automatic Let's Encrypt HTTPS)**:
  Copy [deploy/Caddyfile](deploy/Caddyfile) to `/etc/caddy/Caddyfile`, replace `app.example.com` with your domain, and reload Caddy (`sudo systemctl reload caddy`).
- **Option B — Nginx + Certbot**:
  Copy [deploy/nginx.conf](deploy/nginx.conf) to `/etc/nginx/sites-available/venturepilot.conf`, update `server_name` and certificate paths, enable the site, test (`sudo nginx -t`), and reload Nginx (`sudo systemctl reload nginx`).

---

## 4. WAL-Safe SQLite Backup & Restore

Because SQLite runs in WAL (`Write-Ahead Logging`) mode, **never** back up `data/venturepilot.db` with `cp` while the server is running—that can miss uncommitted frames in `venturepilot.db-wal` and corrupt the copy.

Use the provided scripts built on `better-sqlite3`'s native SQLite Online Backup API (safe while live, followed by `PRAGMA integrity_check`):

### Manual / Scheduled Backup
```bash
# Creates a timestamped verified backup in ./backups and keeps the 14 most recent snapshots
npm run db:backup
# Or directly with custom options:
node scripts/backup-db.mjs --source ./data/venturepilot.db --out ./backups --keep 14
```

### Cron Example (Daily at 02:00 UTC)
Edit crontab (`crontab -e`) on the host (or run against the mounted `./data` directory):
```cron
0 2 * * * cd /opt/venturepilot-ai && /usr/bin/node scripts/backup-db.mjs --source ./data/venturepilot.db --out ./backups --keep 14 >> /var/log/venturepilot-backup.log 2>&1
```

### Restore Procedure (Step-by-Step)
1. **Stop the running application** to prevent concurrent writes during restore:
   ```bash
   docker compose stop venturepilot
   ```
2. **Run the restore script** (validates backup integrity first, saves a `.pre-restore-*` safety snapshot, clears stale `-wal`/`-shm`, and restores via SQLite's backup API):
   ```bash
   node scripts/restore-db.mjs --file ./backups/venturepilot-2026-12-07T02-00-00-000Z.db --target ./data/venturepilot.db --confirm
   ```
3. **Start the application and verify readiness**:
   ```bash
   docker compose start venturepilot
   curl -fsS http://127.0.0.1:3000/api/v1/health/ready
   ```
