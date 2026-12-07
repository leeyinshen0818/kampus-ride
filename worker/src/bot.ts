import { Bot, webhookCallback } from 'grammy';
import { upsertUser } from './auth';
import { nowS } from './lib';
import type { Bindings } from './types';

let cached: { token: string; bot: Bot; handle: (req: Request) => Promise<Response> } | null = null;

/** One Bot per isolate (grammY calls getMe once on the first webhook update). */
function setup(env: Bindings) {
  if (cached?.token === env.BOT_TOKEN) return cached;

  const bot = new Bot(env.BOT_TOKEN);

  bot.command('start', async (ctx) => {
    if (ctx.from) await upsertUser(env.DB, ctx.from, 'passenger', nowS(), true);
    await ctx.reply(
      'Welcome to Kampus Ride 🚗\nPost a ride request, or offer rides to fellow UTM students. ' +
        "You'll get updates about your rides here.",
      env.MINIAPP_URL
        ? { reply_markup: { inline_keyboard: [[{ text: 'Open Kampus Ride', web_app: { url: env.MINIAPP_URL } }]] } }
        : undefined,
    );
  });

  // Log and swallow handler errors so Telegram doesn't retry the update forever.
  bot.catch((err) => console.error('bot error', err.error));

  cached = { token: env.BOT_TOKEN, bot, handle: webhookCallback(bot, 'cloudflare-mod') };
  return cached;
}

export const getBot = (env: Bindings) => setup(env).bot;
export const handleWebhook = (env: Bindings, req: Request) => setup(env).handle(req);
