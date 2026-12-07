import { Hono } from 'hono';
import { DRIVER_MESSAGE_MAX, RIDE_ETA_MAX_MIN } from '../../../shared/types';
import { MAX_ETA_MIN, MAX_PRICE_RM } from '../config';
import { loadRide } from '../db';
import { ApiError, idParam, int, nowS, num, optText, readBody } from '../lib';
import { notifyAccepted, notifyDriverCancelled, notifyFirstOffer, notifyRideUpdate } from '../notify';
import type { AppEnv } from '../types';

const offers = new Hono<AppEnv>();

/** Approved driver makes or edits their single offer on an open request. */
offers.put('/requests/:id/offer', async (c) => {
  const requestId = idParam(c);
  const me = c.get('user').telegram_id;
  const db = c.env.DB;

  const b = await readBody(c);
  const price = Math.round(num(b.price_rm, 'price_rm', 0, MAX_PRICE_RM) * 100) / 100;
  const eta = int(b.eta_min, 'eta_min', 0, MAX_ETA_MIN);

  const [driver, req] = await Promise.all([
    db.prepare('SELECT approved FROM drivers WHERE user_id = ?1').bind(me).first<{ approved: number }>(),
    db
      .prepare('SELECT passenger_id, from_label, to_label FROM requests WHERE id = ?1')
      .bind(requestId)
      .first<{ passenger_id: number; from_label: string; to_label: string }>(),
  ]);
  if (!driver) throw new ApiError(403, 'driver_not_registered');
  if (!driver.approved) throw new ApiError(403, 'driver_not_approved');
  if (!req) throw new ApiError(404, 'request_not_found');
  if (req.passenger_id === me) throw new ApiError(403, 'own_request');

  const now = nowS();
  // Insert only while the request is still open; UNIQUE(request_id, driver_id) makes it an upsert.
  // Same transaction: count offer rows, to detect the request's first-ever offer.
  const [res, count] = await db.batch([
    db
      .prepare(
      `INSERT INTO offers (request_id, driver_id, price_rm, eta_min, status, created_at, updated_at)
       SELECT ?1, ?2, ?3, ?4, 'active', ?5, ?5
       WHERE EXISTS (SELECT 1 FROM requests WHERE id = ?1 AND status = 'open' AND depart_at > ?5)
       ON CONFLICT (request_id, driver_id) DO UPDATE SET
         price_rm = excluded.price_rm, eta_min = excluded.eta_min, status = 'active', updated_at = excluded.updated_at
       RETURNING created_at`,
      )
      .bind(requestId, me, price, eta, now),
    db.prepare('SELECT COUNT(*) AS n FROM offers WHERE request_id = ?1').bind(requestId),
  ]);
  const inserted = res.results[0] as { created_at: number } | undefined;
  if (!inserted) throw new ApiError(409, 'request_not_open');
  // First offer only: a brand-new row that is the only offer row the request has ever had.
  if (inserted.created_at === now && (count.results[0] as { n: number }).n === 1) notifyFirstOffer(c, req.passenger_id, req);
  return c.json({ ok: true });
});

/** Driver withdraws their active offer. */
offers.delete('/requests/:id/offer', async (c) => {
  const res = await c.env.DB.prepare(
    `UPDATE offers SET status = 'withdrawn', updated_at = ?1
     WHERE request_id = ?2 AND driver_id = ?3 AND status = 'active'`,
  )
    .bind(nowS(), idParam(c), c.get('user').telegram_id)
    .run();
  if (!res.meta.changes) throw new ApiError(409, 'offer_not_active');
  return c.json({ ok: true });
});

/**
 * Request owner confirms one offer. One D1 batch (= one transaction):
 *  1. request open -> confirmed, only if still open, not departed and the offer is active.
 *     If pickup is within 15 min, the driver is already "coming": driver_eta_at = now + offer ETA.
 *  2. that offer -> accepted
 *  3. other active offers on the request -> void
 * Steps 2–3 are guarded on step 1 having happened.
 */
offers.post('/offers/:id/accept', async (c) => {
  const offerId = idParam(c);
  const db = c.env.DB;
  const offer = await db
    .prepare(
      `SELECT o.request_id, r.passenger_id FROM offers o JOIN requests r ON r.id = o.request_id WHERE o.id = ?1`,
    )
    .bind(offerId)
    .first<{ request_id: number; passenger_id: number }>();
  if (!offer) throw new ApiError(404, 'offer_not_found');
  if (offer.passenger_id !== c.get('user').telegram_id) throw new ApiError(403, 'forbidden');

  const rid = offer.request_id;
  const now = nowS();
  const confirmedWithThis = `EXISTS (SELECT 1 FROM requests WHERE id = ?3 AND status = 'confirmed' AND confirmed_offer_id = ?1)`;
  const [upd] = await db.batch([
    db
      .prepare(
        `UPDATE requests SET status = 'confirmed', confirmed_offer_id = ?1, updated_at = ?2,
           driver_eta_at = CASE WHEN depart_at <= ?2 + 900
                                THEN ?2 + 60 * (SELECT eta_min FROM offers WHERE id = ?1) END,
           driver_message = NULL, driver_message_at = NULL
         WHERE id = ?3 AND status = 'open' AND depart_at > ?2
           AND EXISTS (SELECT 1 FROM offers WHERE id = ?1 AND request_id = ?3 AND status = 'active')`,
      )
      .bind(offerId, now, rid),
    db
      .prepare(`UPDATE offers SET status = 'accepted', updated_at = ?2 WHERE id = ?1 AND status = 'active' AND ${confirmedWithThis}`)
      .bind(offerId, now, rid),
    db
      .prepare(
        `UPDATE offers SET status = 'void', updated_at = ?2
         WHERE request_id = ?3 AND id != ?1 AND status = 'active' AND ${confirmedWithThis}`,
      )
      .bind(offerId, now, rid),
  ]);

  if (!upd.meta.changes) {
    const state = await db
      .prepare(
        `SELECT r.status, r.depart_at, o.status AS offer_status
         FROM requests r JOIN offers o ON o.id = ?1 WHERE r.id = ?2`,
      )
      .bind(offerId, rid)
      .first<{ status: string; depart_at: number; offer_status: string }>();
    if (!state || state.status !== 'open' || state.depart_at <= now) throw new ApiError(409, 'request_not_open');
    throw new ApiError(409, 'offer_not_active');
  }

  const ride = await loadRide(db, rid);
  if (ride) notifyAccepted(c, ride);
  return c.json({ ride });
});

/**
 * Accepted driver backs out. Request returns to open; their offer -> cancelled;
 * previously voided offers -> active so the passenger can pick another driver right away.
 */
offers.post('/requests/:id/driver-cancel', async (c) => {
  const rid = idParam(c);
  const me = c.get('user').telegram_id;
  const db = c.env.DB;

  const mine = await db
    .prepare(
      `SELECT o.id FROM offers o JOIN requests r ON r.id = o.request_id
       WHERE o.request_id = ?1 AND o.driver_id = ?2 AND o.status = 'accepted'
         AND r.status = 'confirmed' AND r.confirmed_offer_id = o.id`,
    )
    .bind(rid, me)
    .first<{ id: number }>();
  if (!mine) throw new ApiError(403, 'not_your_ride');

  const ride = await loadRide(db, rid); // for the passenger notification
  const now = nowS();
  const reopened = `(SELECT status FROM requests WHERE id = ?3) = 'open'`;
  const [upd] = await db.batch([
    db
      .prepare(
        `UPDATE requests SET status = 'open', confirmed_offer_id = NULL, updated_at = ?2,
           driver_eta_at = NULL, driver_message = NULL, driver_message_at = NULL
         WHERE id = ?3 AND status = 'confirmed' AND confirmed_offer_id = ?1`,
      )
      .bind(mine.id, now, rid),
    db
      .prepare(`UPDATE offers SET status = 'cancelled', updated_at = ?2 WHERE id = ?1 AND status = 'accepted' AND ${reopened}`)
      .bind(mine.id, now, rid),
    db
      .prepare(`UPDATE offers SET status = 'active', updated_at = ?2 WHERE request_id = ?3 AND status = 'void' AND ${reopened}`)
      .bind(mine.id, now, rid),
  ]);
  if (!upd.meta.changes) throw new ApiError(409, 'ride_not_confirmed');
  if (ride) notifyDriverCancelled(c, ride);
  return c.json({ ok: true });
});

/** Accepted driver updates their ETA (-> absolute driver_eta_at) and/or the latest message. */
offers.post('/requests/:id/ride-update', async (c) => {
  const rid = idParam(c);
  const me = c.get('user').telegram_id;
  const db = c.env.DB;

  const b = await readBody(c);
  const eta = b.eta_min == null ? null : int(b.eta_min, 'eta_min', 1, RIDE_ETA_MAX_MIN);
  const message = optText(b.message, 'message', DRIVER_MESSAGE_MAX);
  if (eta == null && message == null) throw new ApiError(400, 'nothing_to_update');

  const now = nowS();
  const res = await db
    .prepare(
      `UPDATE requests SET
         driver_eta_at = COALESCE(?1, driver_eta_at),
         driver_message = COALESCE(?2, driver_message),
         driver_message_at = CASE WHEN ?2 IS NULL THEN driver_message_at ELSE ?3 END,
         updated_at = ?3
       WHERE id = ?4 AND status = 'confirmed'
         AND confirmed_offer_id = (SELECT id FROM offers WHERE request_id = ?4 AND driver_id = ?5 AND status = 'accepted')`,
    )
    .bind(eta == null ? null : now + eta * 60, message, now, rid, me)
    .run();
  if (!res.meta.changes) throw new ApiError(403, 'not_your_ride');

  const ride = await loadRide(db, rid);
  if (ride) notifyRideUpdate(c, ride, eta != null, message != null);
  return c.json({ ride });
});

export default offers;
