# kampus-ride

A Telegram Mini App for UTM Skudai students to arrange rides. See [CLAUDE.md](CLAUDE.md) for the spec.

## Setup

```sh
npm i
cp .dev.vars.example .dev.vars        # set BOT_TOKEN; DEV_MODE="true" enables browser dev users
npm run db:migrate:local              # creates the local D1 database in .wrangler/
npm run dev                           # wrangler dev on :8787 + Vite on :5173 (proxies /api)
```

Open http://localhost:5173. Outside Telegram, a dev-user switcher (passenger1/2, driver1/2) appears.

Checks:
- `GET /api/health` → `{"ok":true,"dev_mode":true,...}`
- `GET /api/me` with header `X-Dev-User: passenger1` → the current user

## Remote (only when going to prod)

```sh
npx wrangler d1 create kampus-ride    # put the returned database_id in wrangler.toml
npm run db:migrate:remote
npx wrangler secret put BOT_TOKEN
npm run deploy
```
