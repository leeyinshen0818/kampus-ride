import { Hono } from 'hono';
import { auth } from './auth';
import type { AppEnv } from './types';

const app = new Hono<AppEnv>();

// Public
app.get('/api/health', (c) =>
  c.json({ ok: true, dev_mode: c.env.DEV_MODE === 'true', now: Math.floor(Date.now() / 1000) }),
);

// Everything else under /api requires a verified user.
app.use('/api/*', auth);

app.get('/api/me', async (c) => {
  const user = c.get('user');
  const driver = await c.env.DB.prepare('SELECT * FROM drivers WHERE user_id = ?1').bind(user.telegram_id).first();
  return c.json({ user, driver: driver ?? null });
});

app.notFound((c) => c.json({ error: 'not_found' }, 404));

// Telegram bot webhook (grammY webhookCallback "cloudflare-mod" in M2).
app.post('/bot', (c) => c.text('ok'));

export default app;
