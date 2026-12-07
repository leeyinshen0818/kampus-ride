import { contactUrl, type Person } from '../../shared/types';

/** Minimal typing for the bits of window.Telegram.WebApp we use. */
type TelegramWebApp = {
  initData: string;
  ready(): void;
  expand(): void;
  isVersionAtLeast(version: string): boolean;
  showConfirm(message: string, callback: (ok: boolean) => void): void;
  openTelegramLink(url: string): void;
  requestWriteAccess(callback?: (allowed: boolean) => void): void;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export const tg: TelegramWebApp | undefined = window.Telegram?.WebApp;

/** True when opened as a Mini App inside Telegram (initData is empty in a normal browser). */
export const insideTelegram = Boolean(tg?.initData);

/** Yes/no dialog: Telegram's native popup inside Telegram, window.confirm in a browser. */
export function ask(message: string): Promise<boolean> {
  if (insideTelegram && tg) return new Promise((resolve) => tg.showConfirm(message, resolve));
  return Promise.resolve(window.confirm(message));
}

/** Open a PM with someone. Only called on tap. */
export function openContact(p: Pick<Person, 'telegram_id' | 'username'>) {
  const url = contactUrl(p);
  if (insideTelegram && tg && url.startsWith('https://t.me/')) tg.openTelegramLink(url);
  else if (url.startsWith('tg://')) window.location.href = url; // no username: best effort
  else window.open(url, '_blank', 'noopener');
}

/** Ask Telegram to let the bot PM this user. Resolves false outside Telegram / on old clients. */
export function requestWriteAccess(): Promise<boolean> {
  if (!insideTelegram || !tg?.isVersionAtLeast('6.9')) return Promise.resolve(false);
  return new Promise((resolve) => tg.requestWriteAccess((allowed) => resolve(allowed)));
}
