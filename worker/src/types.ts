import type { User } from '../../shared/types';

export type Bindings = {
  DB: D1Database;
  BOT_TOKEN: string;
  DEV_MODE: string;
  /** Telegram sends it in X-Telegram-Bot-Api-Secret-Token on every webhook call. */
  WEBHOOK_SECRET: string;
  /** Public https URL of the Mini App (web_app buttons). */
  MINIAPP_URL?: string;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: { user: User };
};
