import { Hono } from 'hono';
import { nowS, readBody, text } from '../lib';
import type { AppEnv } from '../types';
import { loadMe } from './me';

const driver = new Hono<AppEnv>();

/** Register or update car info. `approved` is never touched here (admin whitelist). */
driver.post('/driver/register', async (c) => {
  const b = await readBody(c);
  const plate = text(b.plate, 'plate', 15).toUpperCase().replace(/\s+/g, ' ');
  const carModel = text(b.car_model, 'car_model', 40);
  const carColour = text(b.car_colour, 'car_colour', 20);
  const id = c.get('user').telegram_id;
  const db = c.env.DB;

  await db.batch([
    db
      .prepare(
        `INSERT INTO drivers (user_id, plate, car_model, car_colour) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(user_id) DO UPDATE SET
           plate = excluded.plate, car_model = excluded.car_model, car_colour = excluded.car_colour`,
      )
      .bind(id, plate, carModel, carColour),
    db.prepare(`UPDATE users SET role = 'driver', updated_at = ?1 WHERE telegram_id = ?2`).bind(nowS(), id),
  ]);
  return c.json(await loadMe(db, id));
});

export default driver;
