import { Hono } from 'hono';
import { MAX_PAX, type FeedRequest, type FeedResponse, type Offer, type Person } from '../../../shared/types';
import { MY_RIDE_VISIBLE_AFTER_DEPART_S } from '../config';
import { loadRide, OFFER_SELECT, REQUEST_SELECT, toOffer, toPassenger, type OfferRow, type RequestRow } from '../db';
import { ApiError, idParam, int, nowS, optNum, optText, readBody, text } from '../lib';
import { notifyPassengerCancelled } from '../notify';
import type { AppEnv } from '../types';

const requests = new Hono<AppEnv>();

/** Passenger posts a ride request. */
requests.post('/requests', async (c) => {
  const user = c.get('user');
  if (user.role !== 'passenger') throw new ApiError(403, 'passenger_only');

  const b = await readBody(c);
  const now = nowS();
  const departAt = int(b.depart_at, 'depart_at', now + 1, Number.MAX_SAFE_INTEGER);
  const values = [
    user.telegram_id,
    text(b.from_label, 'from_label', 100),
    optNum(b.from_lat, 'from_lat', -90, 90),
    optNum(b.from_lng, 'from_lng', -180, 180),
    text(b.to_label, 'to_label', 100),
    optNum(b.to_lat, 'to_lat', -90, 90),
    optNum(b.to_lng, 'to_lng', -180, 180),
    departAt,
    b.pax == null ? 1 : int(b.pax, 'pax', 1, MAX_PAX),
    optText(b.note, 'note', 200),
    now,
  ];

  const row = await c.env.DB.prepare(
    `INSERT INTO requests (passenger_id, from_label, from_lat, from_lng, to_label, to_lat, to_lng,
                           depart_at, pax, note, status, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'open', ?11, ?11)
     RETURNING id`,
  )
    .bind(...values)
    .first<{ id: number }>();
  return c.json({ id: row!.id }, 201);
});

/** Owner cancels their request (open or confirmed). All live offers become void. */
requests.post('/requests/:id/cancel', async (c) => {
  const id = idParam(c);
  const db = c.env.DB;
  const req = await db.prepare('SELECT passenger_id FROM requests WHERE id = ?1').bind(id).first<{ passenger_id: number }>();
  if (!req) throw new ApiError(404, 'request_not_found');
  if (req.passenger_id !== c.get('user').telegram_id) throw new ApiError(403, 'forbidden');

  const ride = await loadRide(db, id); // non-null if it was confirmed: the driver gets notified
  const now = nowS();
  const [upd] = await db.batch([
    db
      .prepare(
        `UPDATE requests SET status = 'cancelled', updated_at = ?1,
           driver_eta_at = NULL, driver_message = NULL, driver_message_at = NULL
         WHERE id = ?2 AND status IN ('open', 'confirmed')`,
      )
      .bind(now, id),
    db
      .prepare(
        `UPDATE offers SET status = 'void', updated_at = ?1
         WHERE request_id = ?2 AND status IN ('active', 'accepted')
           AND (SELECT status FROM requests WHERE id = ?2) = 'cancelled'`,
      )
      .bind(now, id),
  ]);
  if (!upd.meta.changes) throw new ApiError(409, 'request_not_cancellable');
  if (ride) notifyPassengerCancelled(c, ride);
  return c.json({ ok: true });
});

/**
 * Feed: open requests not yet departed + my confirmed rides (as passenger or accepted driver).
 * Offers are shaped per viewer: owner sees all active offers, others only their own + a count.
 * Usernames (contact) are only exposed between the two parties of a confirmed ride.
 * Expiry is lazy (filter by depart_at); no cron.
 */
requests.get('/feed', async (c) => {
  const me = c.get('user').telegram_id;
  const now = nowS();
  const db = c.env.DB;

  const { results: rows } = await db
    .prepare(
      `${REQUEST_SELECT}
       WHERE (r.status = 'open' AND r.depart_at > ?1)
          OR (r.status = 'confirmed' AND r.depart_at > ?2
              AND (r.passenger_id = ?3
                   OR EXISTS (SELECT 1 FROM offers x WHERE x.id = r.confirmed_offer_id AND x.driver_id = ?3)))
       ORDER BY r.depart_at ASC, r.id ASC
       LIMIT 200`,
    )
    .bind(now, now - MY_RIDE_VISIBLE_AFTER_DEPART_S, me)
    .all<RequestRow>();

  const byRequest = new Map<number, Offer[]>();
  if (rows.length) {
    const { results: offerRows } = await db
      .prepare(
        `${OFFER_SELECT}
         WHERE o.request_id IN (SELECT value FROM json_each(?1)) AND o.status IN ('active', 'accepted')
         ORDER BY o.price_rm ASC, o.eta_min ASC, o.id ASC`,
      )
      .bind(JSON.stringify(rows.map((r) => r.id)))
      .all<OfferRow>();
    for (const o of offerRows) {
      const list = byRequest.get(o.request_id) ?? [];
      list.push(toOffer(o));
      byRequest.set(o.request_id, list);
    }
  }

  const anon = (p: Person): Person => ({ ...p, username: null });
  const anonOffer = (o: Offer): Offer => ({ ...o, driver: anon(o.driver) });

  const feed: FeedRequest[] = rows.map((r) => {
    const all = byRequest.get(r.id) ?? [];
    const active = all.filter((o) => o.status === 'active');
    const isOwner = r.passenger_id === me;
    const ride = r.status === 'confirmed' ? (all.find((o) => o.id === r.confirmed_offer_id) ?? null) : null;
    // The feed query only returns confirmed requests to their two parties; check again anyway.
    const isParty = !!ride && (isOwner || ride.driver.telegram_id === me);
    const mine = all.find((o) => o.driver.telegram_id === me);
    return {
      id: r.id,
      passenger: isParty ? toPassenger(r) : anon(toPassenger(r)),
      from_label: r.from_label,
      from_lat: r.from_lat,
      from_lng: r.from_lng,
      to_label: r.to_label,
      to_lat: r.to_lat,
      to_lng: r.to_lng,
      depart_at: r.depart_at,
      pax: r.pax,
      note: r.note,
      status: r.status,
      created_at: r.created_at,
      offer_count: active.length,
      offers: isOwner ? active.map(anonOffer) : [],
      my_offer: mine ? anonOffer(mine) : null,
      confirmed_offer: isParty ? ride : null,
      driver_eta_at: isParty ? r.driver_eta_at : null,
      driver_message: isParty ? r.driver_message : null,
      driver_message_at: isParty ? r.driver_message_at : null,
    };
  });

  return c.json({ now, requests: feed } satisfies FeedResponse);
});

export default requests;
