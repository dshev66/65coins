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

Стек на том же сервере, что и другие сайты: **nginx** (80/443) + **pm2** (API на `127.0.0.1:8787`). Caddy/Docker не используются — порты 80/443 уже заняты nginx.

### Что нужно заранее

- Сервер с nginx, certbot, pm2, **Node 22** (можно рядом с системным Node 20)
- DNS A/AAAA → IP сервера для `app.65coins.com` и `api.65coins.com`
- UFW: только OpenSSH + Nginx Full (порт **8787 не открывать**)

### 1. Код и каталоги

```bash
# пример layout на akamatera2
/var/arny/releases/65coins     # исходники + build
/var/www/app.65coins.com       # статика PWA
/var/lib/65coins/              # SQLite (владелец deploy, 750)
```

Синхронизируй репозиторий в `/var/arny/releases/65coins`, затем:

```bash
cd /var/arny/releases/65coins
pnpm install --frozen-lockfile
pnpm --filter @65coins/core build
pnpm --filter @65coins/crypto build
pnpm --filter @65coins/api build
```

### 2. Секреты API

```bash
cp deploy/env.production.example apps/api/.env
chmod 600 apps/api/.env
# сгенерируй SESSION_SECRET и TOKEN_ENCRYPTION_KEY:
#   openssl rand -hex 32
```

| Переменная | Значение |
|---|---|
| `NODE_ENV` | `production` |
| `HOST` | `127.0.0.1` (обязательно) |
| `PORT` | `8787` |
| `PUBLIC_WEB_URL` | `https://app.65coins.com` (на этапе HTTP — `http://…`) |
| `CORS_ORIGIN` | то же, что `PUBLIC_WEB_URL` |
| `DATABASE_URL` | `file:/var/lib/65coins/65coins-api.sqlite` |
| `SESSION_SECRET` | `openssl rand -hex 32` (≥ 32 символа) |
| `TOKEN_ENCRYPTION_KEY` | `openssl rand -hex 32` (64 hex) |
| `COOKIE_SECURE` | `false` до TLS, затем `true` |
| Google-поля | пустые на первом деплое |

### 3. Сборка web

`VITE_*` вшиваются **на этапе сборки**:

```bash
export VITE_API_BASE_URL=https://api.65coins.com   # на этапе HTTP: http://api.65coins.com
export VITE_APP_NAME=65coins
export VITE_DEFAULT_LOCALE=ru
pnpm --filter @65coins/web build
rsync -a --delete apps/web/dist/ /var/www/app.65coins.com/
```

### 4. pm2

```bash
# Node 22 binary (не подменять /usr/bin/node, если боты на Node 20)
export NODE22_BIN=/usr/local/lib/node-v22/bin/node
pm2 start deploy/ecosystem.config.cjs
pm2 save
```

### 5. nginx

Конфиги: [deploy/nginx/](deploy/nginx/).

```bash
sudo cp deploy/nginx/app.65coins.com.conf /etc/nginx/sites-available/
sudo cp deploy/nginx/api.65coins.com.conf /etc/nginx/sites-available/
sudo ln -sf /etc/nginx/sites-available/app.65coins.com.conf /etc/nginx/sites-enabled/
sudo ln -sf /etc/nginx/sites-available/api.65coins.com.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 6. HTTPS (после DNS)

```bash
sudo certbot --nginx -d app.65coins.com -d api.65coins.com
```

Затем в `apps/api/.env`: `PUBLIC_WEB_URL` / `CORS_ORIGIN` на `https://…`, `COOKIE_SECURE=true`; пересобери web с `VITE_API_BASE_URL=https://api.65coins.com`; `pm2 restart 65coins-api`.

### 7. Проверка

- https://app.65coins.com — PWA
- https://api.65coins.com/health — API
- `ss -tlnp | grep 8787` — только `127.0.0.1`

### 8. Обновление

```bash
cd /var/arny/releases/65coins
# sync / pull
pnpm install --frozen-lockfile
pnpm build   # с нужным VITE_API_BASE_URL
rsync -a --delete apps/web/dist/ /var/www/app.65coins.com/
pm2 restart 65coins-api
```

### 9. Бэкап SQLite

```bash
cp /var/lib/65coins/65coins-api.sqlite backup-$(date +%F).sqlite
```

### Архитектура прод

```
Internet
   │
   ▼
 nginx :80/:443  ──► /var/www/app.65coins.com  (статика + SPA)
                 ──► 127.0.0.1:8787            (pm2 65coins-api)
```

## Google OAuth (отдельный этап)

1. Google Cloud Console → OAuth 2.0 **Web** client
2. Redirect URI: `https://api.65coins.com/auth/google/callback`
3. JS origins: `https://app.65coins.com`
4. Включить **Google Drive API**, scope `drive.appdata`
5. Заполнить `GOOGLE_*` в `apps/api/.env`, `pm2 restart 65coins-api`

## Security notes

- Never commit real `.env` files
- API binds to `127.0.0.1` only; do not open port 8787 in the firewall
- App password stays on device; server never sees ledger plaintext
- Google refresh tokens encrypted at rest (`TOKEN_ENCRYPTION_KEY`)
- In production after TLS: `COOKIE_SECURE=true` and strong random secrets

## Workspaces

- `@65coins/web` — `apps/web`
- `@65coins/api` — `apps/api`
- `@65coins/core` — `packages/core`
- `@65coins/crypto` — `packages/crypto`
