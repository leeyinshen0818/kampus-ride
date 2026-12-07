import { Hono } from 'hono';
import { auth } from './auth';
import { handleWebhook } from './bot';
import { ApiError } from './lib';
import driver from './routes/driver';
import me from './routes/me';
import offers from './routes/offers';
import requests from './routes/requests';
import type { AppEnv } from './types';

const app = new Hono<AppEnv>();

// Public
app.get('/api/health', (c) =>
  c.json({ ok: true, dev_mode: c.env.DEV_MODE === 'true', now: Math.floor(Date.now() / 1000) }),
);

// Everything else under /api requires a verified user.
app.use('/api/*', auth);
app.route('/api', me);
app.route('/api', driver);
app.route('/api', requests);
app.route('/api', offers);

// Telegram bot webhook. Telegram echoes the secret set via setWebhook (scripts/setup-bot.mjs).
app.post('/bot', async (c) => {
  const secret = c.req.header('X-Telegram-Bot-Api-Secret-Token');
  if (!c.env.WEBHOOK_SECRET || secret !== c.env.WEBHOOK_SECRET) return c.json({ error: 'unauthorized' }, 401);
  return handleWebhook(c.env, c.req.raw);
});

app.notFound((c) => c.json({ error: 'not_found' }, 404));
app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ error: err.code }, err.status);
  console.error(err);
  return c.json({ error: 'internal' }, 500);
});

export default app;
