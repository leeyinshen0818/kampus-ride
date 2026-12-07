import type { Context } from 'hono';
import { GrammyError } from 'grammy';
import type { InlineKeyboardButton } from 'grammy/types';
import { contactUrl, type ConfirmedRide, type Person } from '../../shared/types';
import { formatClock, formatDepart } from '../../shared/time';
import { isDevUserId } from './auth';
import { getBot } from './bot';
import type { AppEnv, Bindings } from './types';

type Button = InlineKeyboardButton.UrlButton;

/**
 * Fire-and-forget PM via the bot. Runs in waitUntil and never throws into the API call.
 * Every message gets an "Open app" web_app button. Skips users who haven't allowed the bot to PM them.
 * DEV_MODE + dev user id: console.log instead of calling Telegram.
 */
function send(c: Context<AppEnv>, to: number, text: string, buttons: Button[] = []) {
  c.executionCtx.waitUntil(deliver(c.env, to, text, buttons).catch((e) => console.error('notify failed', to, e)));
}

async function deliver(env: Bindings, to: number, text: string, buttons: Button[]) {
  const rows: InlineKeyboardButton[][] = buttons.map((b) => [b]);
  if (env.MINIAPP_URL) rows.push([{ text: 'Open app', web_app: { url: env.MINIAPP_URL } }]);

  if (env.DEV_MODE === 'true' && isDevUserId(to)) {
    const labels = rows.flat().map((b) => ('url' in b ? `[${b.text} → ${b.url}]` : `[${b.text}]`));
    console.log(`[notify → ${to}] ${text.replace(/\n/g, ' | ')} ${labels.join(' ')}`);
    return;
  }

  const user = await env.DB.prepare('SELECT bot_started FROM users WHERE telegram_id = ?1')
    .bind(to)
    .first<{ bot_started: number }>();
  if (!user?.bot_started) return;

  const api = getBot(env).api;
  try {
    await api.sendMessage(to, text, { reply_markup: { inline_keyboard: rows } });
  } catch (e) {
    if (!(e instanceof GrammyError)) throw e;
    if (e.error_code === 403) {
      // User blocked the bot / never started it.
      await env.DB.prepare('UPDATE users SET bot_started = 0 WHERE telegram_id = ?1').bind(to).run();
      return;
    }
    // tg://user?id links fail when the target's privacy settings forbid them: resend without those buttons.
    if (e.error_code === 400 && /BUTTON_USER/i.test(e.description)) {
      const safe = rows.filter((r) => !r.some((b) => 'url' in b && b.url.startsWith('tg://')));
      await api.sendMessage(to, text, { reply_markup: { inline_keyboard: safe } });
      return;
    }
    throw e;
  }
}

const route = (r: { from_label: string; to_label: string }) => `${r.from_label} → ${r.to_label}`;
const rm = (n: number) => `RM ${n % 1 ? n.toFixed(2) : n}`;
const car = (r: ConfirmedRide) => `${r.car.car_colour} ${r.car.car_model} (${r.car.plate})`;
const contact = (text: string, p: Person): Button => ({ text, url: contactUrl(p) });

/** 1. Offer accepted → driver (full ride details) and passenger (short confirmation). */
export function notifyAccepted(c: Context<AppEnv>, r: ConfirmedRide) {
  send(
    c,
    r.driver.telegram_id,
    [
      `✅ Ride confirmed`,
      `${r.passenger.first_name} · ${route(r)}`,
      `Pickup: ${formatDepart(r.depart_at)}`,
      `Pax: ${r.pax}`,
      ...(r.note ? [`Note: ${r.note}`] : []),
    ].join('\n'),
    [contact('Message passenger', r.passenger)],
  );
  send(
    c,
    r.passenger.telegram_id,
    `✅ Ride confirmed: ${route(r)}\n${r.driver.first_name} · ${car(r)}\n${rm(r.price_rm)} · ${formatDepart(r.depart_at)}`,
  );
}

/** 2. First offer on a request → passenger. */
export function notifyFirstOffer(c: Context<AppEnv>, passengerId: number, r: { from_label: string; to_label: string }) {
  send(c, passengerId, `🚗 You got an offer for ${route(r)}`);
}

/** 3. Driver updated ETA and/or message → passenger. */
export function notifyRideUpdate(c: Context<AppEnv>, r: ConfirmedRide, etaChanged: boolean, messageChanged: boolean) {
  const lines = [];
  if (etaChanged && r.driver_eta_at) lines.push(`Driver: arrives ~${formatClock(r.driver_eta_at)}`);
  if (messageChanged && r.driver_message) lines.push(`${r.driver.first_name}: “${r.driver_message}”`);
  if (lines.length) send(c, r.passenger.telegram_id, lines.join('\n'));
}

/** 4a. Driver cancelled → passenger. */
export function notifyDriverCancelled(c: Context<AppEnv>, r: ConfirmedRide) {
  send(
    c,
    r.passenger.telegram_id,
    `❌ ${r.driver.first_name} cancelled your ride ${route(r)} (${formatDepart(r.depart_at)}).\nYour request is open again for new offers.`,
  );
}

/** 4b. Passenger cancelled a confirmed ride → driver. */
export function notifyPassengerCancelled(c: Context<AppEnv>, r: ConfirmedRide) {
  send(
    c,
    r.driver.telegram_id,
    `❌ ${r.passenger.first_name} cancelled the ride ${route(r)} (${formatDepart(r.depart_at)}).`,
  );
}
