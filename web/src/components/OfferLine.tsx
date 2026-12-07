import type { Offer } from '../../../shared/types';
import Avatar from './Avatar';

/** Runs an API call, shows a toast on error, refreshes the feed. Resolves true on success. */
export type Act = (fn: () => Promise<unknown>) => Promise<boolean>;

export const rm = (n: number) => `RM ${n % 1 ? n.toFixed(2) : n}`;
const carLine = (o: Offer) => `${o.car.car_colour} ${o.car.car_model} · ${o.car.plate}`;

/** Driver + car + price (+ offered ETA). */
export default function OfferLine({ offer, showEta = true }: { offer: Offer; showEta?: boolean }) {
  return (
    <div className="offer-line">
      <Avatar person={offer.driver} size={28} />
      <div className="grow">
        <div>
          <strong>{offer.driver.first_name}</strong> · {carLine(offer)}
        </div>
        <div className="price">
          {rm(offer.price_rm)}
          {showEta && ` · ${offer.eta_min} min away`}
        </div>
      </div>
    </div>
  );
}
