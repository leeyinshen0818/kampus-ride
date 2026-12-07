import type { ConfirmedRide, Offer, OfferStatus, Person, RequestStatus } from '../../shared/types';

/** Offer joined with its driver (du) and car (d). */
export const OFFER_SELECT = `
  SELECT o.id, o.request_id, o.driver_id, o.price_rm, o.eta_min, o.status, o.updated_at,
         du.first_name AS d_first_name, du.username AS d_username, du.photo_url AS d_photo_url,
         d.plate, d.car_model, d.car_colour
  FROM offers o
  JOIN users du ON du.telegram_id = o.driver_id
  JOIN drivers d ON d.user_id = o.driver_id`;

export type OfferRow = {
  id: number;
  request_id: number;
  driver_id: number;
  price_rm: number;
  eta_min: number;
  status: OfferStatus;
  updated_at: number;
  d_first_name: string;
  d_username: string | null;
  d_photo_url: string | null;
  plate: string;
  car_model: string;
  car_colour: string;
};

export function toOffer(r: OfferRow): Offer {
  return {
    id: r.id,
    request_id: r.request_id,
    driver: { telegram_id: r.driver_id, first_name: r.d_first_name, username: r.d_username, photo_url: r.d_photo_url },
    car: { plate: r.plate, car_model: r.car_model, car_colour: r.car_colour },
    price_rm: r.price_rm,
    eta_min: r.eta_min,
    status: r.status,
    updated_at: r.updated_at,
  };
}

/** Request (r) joined with its passenger (pu). */
export const REQUEST_SELECT = `
  SELECT r.*, pu.first_name AS p_first_name, pu.username AS p_username, pu.photo_url AS p_photo_url
  FROM requests r
  JOIN users pu ON pu.telegram_id = r.passenger_id`;

export type RequestRow = {
  id: number;
  passenger_id: number;
  from_label: string;
  from_lat: number | null;
  from_lng: number | null;
  to_label: string;
  to_lat: number | null;
  to_lng: number | null;
  depart_at: number;
  pax: number;
  note: string | null;
  status: RequestStatus;
  confirmed_offer_id: number | null;
  driver_eta_at: number | null;
  driver_message: string | null;
  driver_message_at: number | null;
  created_at: number;
  updated_at: number;
  p_first_name: string;
  p_username: string | null;
  p_photo_url: string | null;
};

export function toPassenger(r: RequestRow): Person {
  return { telegram_id: r.passenger_id, first_name: r.p_first_name, username: r.p_username, photo_url: r.p_photo_url };
}

/** A confirmed ride with both parties (incl. usernames, for contact buttons). Null unless confirmed. */
export async function loadRide(db: D1Database, requestId: number): Promise<ConfirmedRide | null> {
  const r = await db.prepare(`${REQUEST_SELECT} WHERE r.id = ?1 AND r.status = 'confirmed'`).bind(requestId).first<RequestRow>();
  if (!r?.confirmed_offer_id) return null;
  const o = await db.prepare(`${OFFER_SELECT} WHERE o.id = ?1`).bind(r.confirmed_offer_id).first<OfferRow>();
  if (!o) return null;
  const offer = toOffer(o);
  return {
    request_id: r.id,
    from_label: r.from_label,
    from_lat: r.from_lat,
    from_lng: r.from_lng,
    to_label: r.to_label,
    to_lat: r.to_lat,
    to_lng: r.to_lng,
    depart_at: r.depart_at,
    pax: r.pax,
    note: r.note,
    passenger: toPassenger(r),
    driver: offer.driver,
    car: offer.car,
    price_rm: offer.price_rm,
    eta_min: offer.eta_min,
    driver_eta_at: r.driver_eta_at,
    driver_message: r.driver_message,
    driver_message_at: r.driver_message_at,
  };
}
