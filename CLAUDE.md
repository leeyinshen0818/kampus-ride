# kampus-ride — source of truth

A Telegram Mini App for UTM Skudai students to arrange rides. Passengers and drivers are all UTM students from a student "grab" Telegram group.

## Product
- Replaces the current flow, where a passenger pastes a from/to/date/time template into a Telegram group and drivers PM them.
- Screen: a map on top (~35–40%) and a chat-like feed below (~60%), with a draggable divider.
- A passenger posts a **request card**: from, to, date+time, pax (default 1) and an optional note.
- A driver replies next to a card with a **price (RM)** and an **ETA (minutes)**. The driver types both. They are never computed.
- One offer per driver per request. The driver can edit or withdraw it.
- The passenger confirms one offer. The request becomes `confirmed`, the card's other offers become `void`, and the bot PMs both sides with the car info (plate, model, colour), price and ETA.
- A driver's offers on **other** cards are unaffected. There is no driver status and no time-conflict check. Drivers handle clashes themselves.
- A driver can cancel a confirmed ride. The card goes back to the feed, open for new offers. A passenger can cancel their own request.
- Unconfirmed cards disappear after their depart time (`expired`).
- Roles: anyone can switch between passenger and driver. The first time someone acts as a driver, they register plate/model/colour. Only whitelisted drivers (`drivers.approved = 1`) can make offers.
- Out of scope: in-app chat, payment, route/ETA calculation, ratings.

## Map (M3)
- Centred on UTM Skudai, zoom 14 (`worker/src/config.ts`).
- Shows online drivers within `DRIVER_RADIUS_KM` (5) of the campus centre.
  - Passengers see all online drivers' live avatars.
  - Drivers see other drivers, plus a request pin at each card's **from** point (never passenger GPS).
- While online, a driver posts their location every ~15 s. No update for 5 min means offline.
- Places come from a preset list (config) or a point picked on the map plus a text label.

## Stack
- One Cloudflare Worker (`wrangler.toml` at the repo root) serves:
  - the static frontend (Workers Static Assets from `web/dist`, SPA fallback)
  - `/api/*` (Hono)
  - `/bot`, the Telegram webhook (grammY, `webhookCallback(bot, "cloudflare-mod")`, M2; a placeholder for now)
- D1 (SQLite), binding `DB`. Schema changes go **only** through new files in `worker/migrations/` (`wrangler d1 migrations`).
- Frontend: React + Vite + TypeScript in `web/`, react-leaflet (M3), the `window.Telegram.WebApp` SDK.
- Live updates by polling every 3–5 s. No WebSockets.
- Times are stored as unix seconds UTC and displayed in `Asia/Kuala_Lumpur`.
- npm workspaces: `web`, `worker`. Root scripts: `dev`, `build`, `deploy`, `typecheck`, `db:migrate:local`.

## Auth
- Every `/api/*` route except `/api/health` goes through `auth` (`worker/src/auth.ts`).
- The client sends `Authorization: tma <initData>`. The server verifies the HMAC with BOT_TOKEN and rejects data older than 24 h, then upserts `users` and sets `c.get('user')`.
- `DEV_MODE="true"` (from `.dev.vars` only; `"false"` in `wrangler.toml`): `X-Dev-User: passenger1|passenger2|driver1|driver2` maps to fixed fake users. The frontend shows a dev-user switcher only outside Telegram and when `/api/health` reports `dev_mode`.
- BOT_TOKEN is a secret: `.dev.vars` locally, `wrangler secret put BOT_TOKEN` in prod.

## Milestones
1. **M1**: the feed flow working in a browser (dev users).
2. **M2**: the bot, PM notifications, and a jump to the PM.
3. **M3**: the map.
4. **M4**: preset places, whitelist management, production.

## Rules for Claude
- Keep it simple. Don't add features outside this spec without asking.
- Every API request is authenticated by Telegram initData. **Never trust a user id sent by the client.** Always use `c.get('user').telegram_id`.
- Don't deploy or create remote Cloudflare resources unless asked.
