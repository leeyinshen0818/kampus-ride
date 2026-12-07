export type Bindings = {
  DB: D1Database;
  BOT_TOKEN: string;
  DEV_MODE: string;
};

export type Role = 'passenger' | 'driver';

export type User = {
  telegram_id: number;
  username: string | null;
  first_name: string;
  photo_url: string | null;
  role: Role;
  created_at: number;
  updated_at: number;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: { user: User };
};
