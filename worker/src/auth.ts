import { createMiddleware } from 'hono/factory';
import { INIT_DATA_MAX_AGE_S } from './config';
import type { AppEnv, Role, User } from './types';

type TgUser = { id: number; first_name?: string; username?: string; photo_url?: string };

/** Fake users for testing in a normal browser. Only honoured when DEV_MODE = "true". */
const DEV_USERS: Record<string, TgUser & { role: Role }> = {
  passenger1: { id: 900001, first_name: 'Passenger One', username: 'dev_passenger1', role: 'passenger' },
  passenger2: { id: 900002, first_name: 'Passenger Two', username: 'dev_passenger2', role: 'passenger' },
  driver1: { id: 900101, first_name: 'Driver One', username: 'dev_driver1', role: 'driver' },
  driver2: { id: 900102, first_name: 'Driver Two', username: 'dev_driver2', role: 'driver' },
};

const enc = new TextEncoder();

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(data));
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Verify Telegram Mini App initData.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * Returns the Telegram user on success, null on any failure.
 */
export async function verifyInitData(initData: string, botToken: string, nowS: number): Promise<TgUser | null> {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');

  const secret = await hmac(enc.encode('WebAppData'), botToken);
  const computed = new Uint8Array(await hmac(secret, dataCheckString));
  const given = hexToBytes(hash);
  if (!given || !timingSafeEqual(computed, given)) return null;

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || nowS - authDate > INIT_DATA_MAX_AGE_S) return null;

  try {
    const user = JSON.parse(params.get('user') ?? '') as TgUser;
    return typeof user?.id === 'number' ? user : null;
  } catch {
    return null;
  }
}

/** Insert the user, or refresh profile fields if they changed (avoids a write on every poll). */
async function upsertUser(db: D1Database, tg: TgUser, defaultRole: Role, nowS: number): Promise<User> {
  const [, sel] = await db.batch<User>([
    db
      .prepare(
        `INSERT INTO users (telegram_id, username, first_name, photo_url, role, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
         ON CONFLICT(telegram_id) DO UPDATE SET
           username = excluded.username,
           first_name = excluded.first_name,
           photo_url = excluded.photo_url,
           updated_at = excluded.updated_at
         WHERE users.username IS NOT excluded.username
            OR users.first_name IS NOT excluded.first_name
            OR users.photo_url IS NOT excluded.photo_url`,
      )
      .bind(tg.id, tg.username ?? null, tg.first_name ?? '', tg.photo_url ?? null, defaultRole, nowS),
    db.prepare('SELECT * FROM users WHERE telegram_id = ?1').bind(tg.id),
  ]);
  return sel.results[0];
}

/**
 * Authenticates every /api request.
 * - `Authorization: tma <initData>` verified against BOT_TOKEN.
 * - DEV_MODE = "true" only: `X-Dev-User: passenger1|passenger2|driver1|driver2`.
 * The user id always comes from verified data, never from the client.
 */
export const auth = createMiddleware<AppEnv>(async (c, next) => {
  const nowS = Math.floor(Date.now() / 1000);
  const header = c.req.header('Authorization') ?? '';

  let tgUser: TgUser | null = null;
  let defaultRole: Role = 'passenger';

  if (header.startsWith('tma ')) {
    if (!c.env.BOT_TOKEN) return c.json({ error: 'server_misconfigured' }, 500);
    tgUser = await verifyInitData(header.slice(4), c.env.BOT_TOKEN, nowS);
  } else if (c.env.DEV_MODE === 'true') {
    const dev = DEV_USERS[c.req.header('X-Dev-User') ?? ''];
    if (dev) {
      const { role, ...rest } = dev;
      tgUser = rest;
      defaultRole = role;
    }
  }

  if (!tgUser) return c.json({ error: 'unauthorized' }, 401);

  c.set('user', await upsertUser(c.env.DB, tgUser, defaultRole, nowS));
  await next();
});
