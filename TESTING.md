# 65coins — чеклист для теста

## Локальный запуск

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

# терминал 1
pnpm --filter @65coins/api build && pnpm --filter @65coins/api start

# терминал 2
pnpm dev:web
```

Открой http://localhost:5173

## Без Google (можно сразу)

1. Создай пароль (мин. 8 символов) на первом входе
2. Settings → импорт CSV из `tech_requirements/.../1Money_27_11_2026 2.csv`
3. Проверь Accounts / Categories / Transactions / Overview
4. `+` → расход / доход / перевод (с курсом при разных валютах)
5. Повтор (recurrence) на будущую дату → блок Scheduled
6. Export encrypted backup → Import merge/replace
7. Lock / Unlock

## Google Drive sync (нужны credentials)

1. Google Cloud Console → OAuth 2.0 Web client
2. Redirect URI: `http://localhost:8787/auth/google/callback` (прод: `https://api.65coins.com/auth/google/callback`)
3. Enable Google Drive API
4. Scope используется: `drive.appdata`
5. Заполни в `apps/api/.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
6. Перезапусти API → Settings → Connect Google → Sync now
7. На втором браузере/устройстве: тот же Google + тот же пароль приложения → данные подтянутся merge

**Важно:** облачный бэкап шифруется паролем приложения. Без пароля ciphertext бесполезен (так и задумано).

## Прод (smoke)

1. `curl -fsS https://api.65coins.com/health` (или http до TLS)
2. Открыть https://app.65coins.com — PWA грузится
3. Создать пароль, добавить транзакцию офлайн
4. Убедиться, что порт 8787 не слушает `0.0.0.0`

## Известные ограничения v1

- Auth meta в SQLite (`node:sqlite`), не Postgres
- iCloud нет
- Live sync по каждой операции нет — snapshot merge по UUID
- Google credentials нужно выписать самому (мы не храним секреты в репо)
