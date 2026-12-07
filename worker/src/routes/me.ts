import { Hono } from 'hono';
import type { Driver, MeResponse, Places, User } from '../../../shared/types';
import { ApiError, nowS, readBody } from '../lib';
import type { AppEnv } from '../types';

export async function loadMe(db: D1Database, userId: number): Promise<MeResponse> {
  const [u, d, last] = await db.batch([
    db.prepare('SELECT * FROM users WHERE telegram_id = ?1').bind(userId),
    db.prepare('SELECT * FROM drivers WHERE user_id = ?1').bind(userId),
    db
      .prepare(
        `SELECT from_label, from_lat, from_lng, to_label, to_lat, to_lng FROM requests
         WHERE passenger_id = ?1 ORDER BY id DESC LIMIT 1`,
      )
      .bind(userId),
  ]);
  return {
    user: u.results[0] as User,
    driver: (d.results[0] as Driver | undefined) ?? null,
    last_request: (last.results[0] as Places | undefined) ?? null,
  };
}

const me = new Hono<AppEnv>();

me.get('/me', async (c) => c.json(await loadMe(c.env.DB, c.get('user').telegram_id)));

/** Switch between passenger and driver. Driver requires a registered car. */
me.post('/me/role', async (c) => {
  const { role } = await readBody(c);
  if (role !== 'passenger' && role !== 'driver') throw new ApiError(400, 'invalid_role');
  const id = c.get('user').telegram_id;

  if (role === 'driver') {
    const driver = await c.env.DB.prepare('SELECT 1 FROM drivers WHERE user_id = ?1').bind(id).first();
    if (!driver) throw new ApiError(409, 'driver_not_registered');
  }
  await c.env.DB.prepare('UPDATE users SET role = ?1, updated_at = ?2 WHERE telegram_id = ?3').bind(role, nowS(), id).run();
  return c.json(await loadMe(c.env.DB, id));
});

/** User granted the bot permission to PM them (Telegram.WebApp.requestWriteAccess). */
me.post('/me/write-access', async (c) => {
  const id = c.get('user').telegram_id;
  await c.env.DB.prepare('UPDATE users SET bot_started = 1, updated_at = ?1 WHERE telegram_id = ?2').bind(nowS(), id).run();
  return c.json(await loadMe(c.env.DB, id));
});

export default me;
