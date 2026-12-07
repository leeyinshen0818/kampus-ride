/** Minimal typing for the bits of window.Telegram.WebApp we use. */
type TelegramWebApp = {
  initData: string;
  ready(): void;
  expand(): void;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export const tg: TelegramWebApp | undefined = window.Telegram?.WebApp;

/** True when opened as a Mini App inside Telegram (initData is empty in a normal browser). */
export const insideTelegram = Boolean(tg?.initData);
