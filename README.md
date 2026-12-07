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

## Test in Telegram

1. In [@BotFather](https://t.me/BotFather): `/newbot` to create a **dev** bot, and copy its token.
2. Fill in `.dev.vars`: `BOT_TOKEN` and `WEBHOOK_SECRET` (a random string: A–Z, a–z, 0–9, `_`, `-`).
3. `npm run dev`, then in another terminal:
   ```sh
   cloudflared tunnel --url http://localhost:5173
   ```
4. Put the printed `https://….trycloudflare.com` URL in `.dev.vars` as both `PUBLIC_URL` and `MINIAPP_URL`, then restart `npm run dev`. Wrangler only reads `.dev.vars` at startup.
5. `npm run bot:setup` sets the webhook (`PUBLIC_URL/bot` with the secret), the /start command and the "Open" menu button.
6. Open the bot in Telegram and send /start, then tap **Open Kampus Ride**.

The tunnel URL changes every time cloudflared restarts. Repeat steps 4–5 when it does.

## Remote (only when going to prod)

```sh
npx wrangler d1 create kampus-ride    # put the returned database_id in wrangler.toml
npm run db:migrate:remote
npx wrangler secret put BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
# set MINIAPP_URL (the deployed URL) as a [vars] entry in wrangler.toml
npm run deploy
PUBLIC_URL=https://<your-worker-url> npm run bot:setup
```
