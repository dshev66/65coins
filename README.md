# 65coins

Offline-first personal finance PWA. Local ledger in IndexedDB, encrypted backups, optional Google Drive sync via Node BFF.

## Stack

| Layer | Tech |
|---|---|
| Web | React + Vite + TypeScript + Dexie + PWA |
| API | Fastify + `node:sqlite` (auth/session/Drive meta) |
| Crypto | AES-GCM + PBKDF2 (client-side) |
| i18n | RU / EN JSON dictionaries |
| Prod | nginx + pm2 (Node 22), TLS via certbot |

## Domains

| Host | Role |
|---|---|
| `65coins.com` | Landing (separate project; not this deploy) |
| `app.65coins.com` | PWA |
| `api.65coins.com` | BFF API |

## Quick start (local)

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @65coins/core build
pnpm --filter @65coins/crypto build
pnpm --filter @65coins/api build && pnpm --filter @65coins/api start
# other terminal:
pnpm dev:web
```

Requires **Node ≥ 22** (`node:sqlite`). Full test checklist: [TESTING.md](TESTING.md).

## Deploy (production)

Same-server stack as other sites: **nginx** (80/443) + **pm2** (API on `127.0.0.1:8787`). Caddy/Docker are not used — ports 80/443 are already taken by nginx.

### Prerequisites

- Server with nginx, certbot, pm2, **Node 22** (can sit beside system Node 20)
- DNS A/AAAA → server IP for `app.65coins.com` and `api.65coins.com`
- UFW: OpenSSH + Nginx Full only (do **not** open port **8787**)

### 1. Code and directories

```bash
# example layout on akamatera2
/var/arny/releases/65coins     # sources + build
/var/www/app.65coins.com       # PWA static files
/var/lib/65coins/              # SQLite (owner deploy, 750)
```

Sync the repository into `/var/arny/releases/65coins`, then:

```bash
cd /var/arny/releases/65coins
pnpm install --frozen-lockfile
pnpm --filter @65coins/core build
pnpm --filter @65coins/crypto build
pnpm --filter @65coins/api build
```

### 2. API secrets

```bash
cp deploy/env.production.example apps/api/.env
chmod 600 apps/api/.env
# generate SESSION_SECRET and TOKEN_ENCRYPTION_KEY:
#   openssl rand -hex 32
```

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `HOST` | `127.0.0.1` (required) |
| `PORT` | `8787` |
| `PUBLIC_WEB_URL` | `https://app.65coins.com` (during HTTP stage — `http://…`) |
| `CORS_ORIGIN` | same as `PUBLIC_WEB_URL` |
| `DATABASE_URL` | `file:/var/lib/65coins/65coins-api.sqlite` |
| `SESSION_SECRET` | `openssl rand -hex 32` (≥ 32 characters) |
| `TOKEN_ENCRYPTION_KEY` | `openssl rand -hex 32` (64 hex) |
| `COOKIE_SECURE` | `false` until TLS, then `true` |
| Google fields | empty on first deploy |

### 3. Web build

`VITE_*` values are baked in **at build time**:

```bash
export VITE_API_BASE_URL=https://api.65coins.com   # during HTTP stage: http://api.65coins.com
export VITE_APP_NAME=65coins
export VITE_DEFAULT_LOCALE=ru
pnpm --filter @65coins/web build
rsync -a --delete apps/web/dist/ /var/www/app.65coins.com/
```

### 4. pm2

```bash
# Node 22 binary (do not replace /usr/bin/node if bots still need Node 20)
export NODE22_BIN=/usr/local/lib/node-v22/bin/node
pm2 start deploy/ecosystem.config.cjs
pm2 save
```

### 5. nginx

Configs: [deploy/nginx/](deploy/nginx/).

```bash
sudo cp deploy/nginx/app.65coins.com.conf /etc/nginx/sites-available/
sudo cp deploy/nginx/api.65coins.com.conf /etc/nginx/sites-available/
sudo ln -sf /etc/nginx/sites-available/app.65coins.com.conf /etc/nginx/sites-enabled/
sudo ln -sf /etc/nginx/sites-available/api.65coins.com.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 6. HTTPS (after DNS)

```bash
sudo certbot --nginx -d app.65coins.com -d api.65coins.com
```

Then in `apps/api/.env`: set `PUBLIC_WEB_URL` / `CORS_ORIGIN` to `https://…`, `COOKIE_SECURE=true`; rebuild web with `VITE_API_BASE_URL=https://api.65coins.com`; `pm2 restart 65coins-api`.

### 7. Smoke check

- https://app.65coins.com — PWA
- https://api.65coins.com/health — API
- `ss -tlnp | grep 8787` — only `127.0.0.1`

### 8. Update

```bash
cd /var/arny/releases/65coins
git pull
pnpm install --frozen-lockfile
pnpm build   # with the correct VITE_API_BASE_URL
rsync -a --delete apps/web/dist/ /var/www/app.65coins.com/
pm2 restart 65coins-api
```

### 9. SQLite backup

```bash
cp /var/lib/65coins/65coins-api.sqlite backup-$(date +%F).sqlite
```

### Production architecture

```
Internet
   │
   ▼
 nginx :80/:443  ──► /var/www/app.65coins.com  (static + SPA)
                 ──► 127.0.0.1:8787            (pm2 65coins-api)
```

## Google OAuth (separate stage)

1. Google Cloud Console → OAuth 2.0 **Web** client
2. Redirect URI: `https://api.65coins.com/auth/google/callback`
3. JS origins: `https://app.65coins.com`
4. Enable **Google Drive API**, scope `drive.appdata`
5. Fill `GOOGLE_*` in `apps/api/.env`, `pm2 restart 65coins-api`

## Security notes

- Never commit real `.env` files
- API binds to `127.0.0.1` only; do not open port 8787 in the firewall
- Optional unlock PIN stays on device as a verifier only (plaintext PIN is never persisted)
- Ledger backups (local JSON and Google Drive) are **not encrypted** — treat Drive access as access to finances
- Google refresh tokens encrypted at rest (`TOKEN_ENCRYPTION_KEY`)
- In production after TLS: `COOKIE_SECURE=true` and strong random secrets

## Workspaces

- `@65coins/web` — `apps/web`
- `@65coins/api` — `apps/api`
- `@65coins/core` — `packages/core`
- `@65coins/crypto` — `packages/crypto`
