import type {
  ConfirmedRide,
  FeedResponse,
  MeResponse,
  NewRequestBody,
  OfferBody,
  RegisterBody,
  RideUpdateBody,
  Role,
} from '../../shared/types';
import { insideTelegram, tg } from './telegram';

export const DEV_USERS = ['passenger1', 'passenger2', 'driver1', 'driver2'] as const;
export type DevUser = (typeof DEV_USERS)[number];

// sessionStorage: per tab, so two tabs can be two different dev users.
const DEV_USER_KEY = 'kampus-ride:dev-user';

export function getDevUser(): DevUser {
  const v = sessionStorage.getItem(DEV_USER_KEY);
  return (DEV_USERS as readonly string[]).includes(v ?? '') ? (v as DevUser) : 'passenger1';
}

export function setDevUser(u: DevUser) {
  sessionStorage.setItem(DEV_USER_KEY, u);
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/** fetch wrapper: attaches Telegram initData, or the dev user outside Telegram (server ignores it unless DEV_MODE). */
async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers = new Headers();
  if (insideTelegram && tg) headers.set('Authorization', `tma ${tg.initData}`);
  else headers.set('X-Dev-User', getDevUser());
  if (body !== undefined) headers.set('Content-Type', 'application/json');

  const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError((data as { error?: string } | null)?.error ?? `http_${res.status}`, res.status);
  return data as T;
}

type Ok = { ok: true };

export const Api = {
  health: () => api<{ ok: boolean; dev_mode: boolean; now: number }>('/api/health'),
  me: () => api<MeResponse>('/api/me'),
  setRole: (role: Role) => api<MeResponse>('/api/me/role', 'POST', { role }),
  register: (b: RegisterBody) => api<MeResponse>('/api/driver/register', 'POST', b),
  feed: () => api<FeedResponse>('/api/feed'),
  createRequest: (b: NewRequestBody) => api<{ id: number }>('/api/requests', 'POST', b),
  cancelRequest: (id: number) => api<Ok>(`/api/requests/${id}/cancel`, 'POST'),
  sendOffer: (id: number, b: OfferBody) => api<Ok>(`/api/requests/${id}/offer`, 'PUT', b),
  withdrawOffer: (id: number) => api<Ok>(`/api/requests/${id}/offer`, 'DELETE'),
  acceptOffer: (offerId: number) => api<{ ride: ConfirmedRide }>(`/api/offers/${offerId}/accept`, 'POST'),
  driverCancel: (id: number) => api<Ok>(`/api/requests/${id}/driver-cancel`, 'POST'),
  rideUpdate: (id: number, b: RideUpdateBody) => api<{ ride: ConfirmedRide }>(`/api/requests/${id}/ride-update`, 'POST', b),
  writeAccess: () => api<MeResponse>('/api/me/write-access', 'POST'),
};

const MESSAGES: Record<string, string> = {
  request_not_open: 'Request already taken or no longer open',
  offer_not_active: 'That offer is no longer available',
  request_not_cancellable: 'This request can no longer be cancelled',
  ride_not_confirmed: 'This ride is no longer confirmed',
  not_your_ride: 'This is not your ride',
  driver_not_registered: 'Register your car first',
  driver_not_approved: 'Your driver account is waiting for approval',
  own_request: "You can't offer on your own request",
  passenger_only: 'Switch to Passenger to post a request',
  invalid_depart_at: 'Pick a time in the future',
  invalid_price_rm: 'Enter a valid price',
  invalid_eta_min: 'Enter a valid ETA in minutes',
  invalid_message: 'Message is too long (max 140)',
  nothing_to_update: 'Enter an ETA or a message',
  invalid_from_label: 'Enter where you are going from',
  invalid_to_label: 'Enter where you are going to',
  invalid_pax: 'Pax must be 1–6',
  invalid_plate: 'Enter your plate number',
  invalid_car_model: 'Enter your car model',
  invalid_car_colour: 'Enter your car colour',
  unauthorized: 'Session expired — reopen the app',
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return MESSAGES[e.code] ?? `Error: ${e.code}`;
  return 'Network error — try again';
}
