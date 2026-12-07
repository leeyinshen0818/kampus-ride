/** Types shared by worker (API) and web (client). Times are unix seconds UTC. */

export type Role = 'passenger' | 'driver';
export type RequestStatus = 'open' | 'confirmed' | 'cancelled' | 'expired';
export type OfferStatus = 'active' | 'withdrawn' | 'accepted' | 'void' | 'cancelled';

export const MAX_PAX = 6;

export interface User {
  telegram_id: number;
  username: string | null;
  first_name: string;
  photo_url: string | null;
  role: Role;
  /** 1 = the bot may PM this user. */
  bot_started: 0 | 1;
  created_at: number;
  updated_at: number;
}

export interface Driver {
  user_id: number;
  plate: string;
  car_model: string;
  car_colour: string;
  approved: 0 | 1;
  online: 0 | 1;
  lat: number | null;
  lng: number | null;
  location_at: number | null;
}

/** Display info about a user. `username` is only filled in on confirmed rides, for the two parties. */
export interface Person {
  telegram_id: number;
  first_name: string;
  username: string | null;
  photo_url: string | null;
}

export interface Car {
  plate: string;
  car_model: string;
  car_colour: string;
}

export interface Offer {
  id: number;
  request_id: number;
  driver: Person;
  car: Car;
  price_rm: number;
  eta_min: number;
  status: OfferStatus;
  updated_at: number;
}

export interface Places {
  from_label: string;
  from_lat: number | null;
  from_lng: number | null;
  to_label: string;
  to_lat: number | null;
  to_lng: number | null;
}

export interface FeedRequest extends Places {
  id: number;
  passenger: Person;
  depart_at: number;
  pax: number;
  note: string | null;
  status: RequestStatus;
  created_at: number;
  /** Number of active offers. */
  offer_count: number;
  /** Request owner only: all active offers. Empty for everyone else. */
  offers: Offer[];
  /** The viewer's own active/accepted offer on this request. */
  my_offer: Offer | null;
  /** Set on confirmed requests (only the passenger and accepted driver see those). */
  confirmed_offer: Offer | null;
  /** Live ride status from the accepted driver (confirmed rides only). */
  driver_eta_at: number | null;
  driver_message: string | null;
  driver_message_at: number | null;
}

export interface FeedResponse {
  now: number;
  requests: FeedRequest[];
}

export interface MeResponse {
  user: User;
  driver: Driver | null;
  /** Viewer's most recent request (for "Same as last time"). */
  last_request: Places | null;
}

export interface NewRequestBody {
  from_label: string;
  to_label: string;
  depart_at: number;
  pax: number;
  note?: string | null;
  from_lat?: number | null;
  from_lng?: number | null;
  to_lat?: number | null;
  to_lng?: number | null;
}

export interface OfferBody {
  price_rm: number;
  eta_min: number;
}

export interface RegisterBody {
  plate: string;
  car_model: string;
  car_colour: string;
}

/** What both sides need once a ride is confirmed (M2: sent by the bot). */
export interface ConfirmedRide extends Places {
  request_id: number;
  depart_at: number;
  pax: number;
  note: string | null;
  passenger: Person;
  driver: Person;
  car: Car;
  price_rm: number;
  eta_min: number;
  driver_eta_at: number | null;
  driver_message: string | null;
  driver_message_at: number | null;
}

export interface RideUpdateBody {
  eta_min?: number;
  message?: string;
}

export const DRIVER_MESSAGE_MAX = 140;
export const RIDE_ETA_MAX_MIN = 120;

/** Telegram link to open a PM with someone. */
export function contactUrl(p: Pick<Person, 'telegram_id' | 'username'>): string {
  return p.username ? `https://t.me/${p.username}` : `tg://user?id=${p.telegram_id}`;
}

export interface ApiErrorBody {
  error: string;
}
