import { insideTelegram, tg } from './telegram';

export const DEV_USERS = ['passenger1', 'passenger2', 'driver1', 'driver2'] as const;
export type DevUser = (typeof DEV_USERS)[number];

const DEV_USER_KEY = 'kampus-ride:dev-user';

export function getDevUser(): DevUser {
  const v = localStorage.getItem(DEV_USER_KEY);
  return (DEV_USERS as readonly string[]).includes(v ?? '') ? (v as DevUser) : 'passenger1';
}

export function setDevUser(u: DevUser) {
  localStorage.setItem(DEV_USER_KEY, u);
}

/** fetch wrapper: attaches Telegram initData, or the dev user outside Telegram (server ignores it unless DEV_MODE). */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (insideTelegram && tg) headers.set('Authorization', `tma ${tg.initData}`);
  else headers.set('X-Dev-User', getDevUser());
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const res = await fetch(path, { ...init, headers });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error((body as { error?: string } | null)?.error ?? `HTTP ${res.status}`);
  return body as T;
}
