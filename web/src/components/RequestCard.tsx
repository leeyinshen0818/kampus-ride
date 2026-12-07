import { useState, type FormEvent } from 'react';
import type { FeedRequest, MeResponse } from '../../../shared/types';
import { Api } from '../api';
import { ask } from '../telegram';
import { formatDepart } from '../../../shared/time';
import Avatar from './Avatar';
import OfferLine, { rm, type Act } from './OfferLine';
import RideView from './RideView';

export type { Act };

type Props = { item: FeedRequest; me: MeResponse; act: Act };


export default function RequestCard({ item, me, act }: Props) {
  const myId = me.user.telegram_id;
  const isOwner = item.passenger.telegram_id === myId;
  const ride = item.confirmed_offer;

  return (
    <article className={`card${item.status === 'confirmed' ? ' confirmed' : ''}${isOwner ? ' mine' : ''}`}>
      <div className="card-head">
        <Avatar person={item.passenger} />
        <span className="name">{isOwner ? 'You' : item.passenger.first_name}</span>
        {item.status === 'confirmed' ? (
          <span className="badge">Confirmed</span>
        ) : (
          <span className="hint">
            {item.offer_count} offer{item.offer_count === 1 ? '' : 's'}
          </span>
        )}
      </div>

      <div className="route">
        {item.from_label} <span className="arrow">→</span> {item.to_label}
      </div>
      <div className="meta">
        {formatDepart(item.depart_at)} · {item.pax} pax
      </div>
      {item.note && <div className="note">“{item.note}”</div>}

      {ride ? (
        <RideView item={item} me={me} act={act} />
      ) : isOwner ? (
        <div className="section">
          {item.offers.length === 0 && <div className="hint">Waiting for drivers…</div>}
          {item.offers.map((o) => (
            <div key={o.id} className="offer">
              <OfferLine offer={o} />
              <button className="primary small" onClick={() => act(() => Api.acceptOffer(o.id))}>
                Confirm
              </button>
            </div>
          ))}
          <button className="danger" onClick={async () => (await ask('Cancel this request?')) && act(() => Api.cancelRequest(item.id))}>
            Cancel request
          </button>
        </div>
      ) : me.user.role === 'driver' ? (
        me.driver?.approved ? (
          <DriverOffer item={item} act={act} />
        ) : (
          <div className="section hint">Waiting for admin approval before you can make offers.</div>
        )
      ) : null}
    </article>
  );
}

/** Driver's inline offer row: send, or show their offer with Edit / Withdraw. */
function DriverOffer({ item, act }: { item: FeedRequest; act: Act }) {
  const mine = item.my_offer;
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(mine ? String(mine.price_rm) : '');
  const [eta, setEta] = useState(mine ? String(mine.eta_min) : '');

  async function send(e: FormEvent) {
    e.preventDefault();
    const ok = await act(() => Api.sendOffer(item.id, { price_rm: Number(price), eta_min: Number(eta) }));
    if (ok) setEditing(false);
  }

  if (mine && !editing) {
    return (
      <div className="section offer">
        <div className="grow">
          Your offer: <strong className="price">{rm(mine.price_rm)}</strong> · {mine.eta_min} min
        </div>
        <button
          className="secondary small"
          onClick={() => {
            setPrice(String(mine.price_rm));
            setEta(String(mine.eta_min));
            setEditing(true);
          }}
        >
          Edit
        </button>
        <button className="danger small" onClick={() => act(() => Api.withdrawOffer(item.id))}>
          Withdraw
        </button>
      </div>
    );
  }

  return (
    <form className="section offer-form" onSubmit={send}>
      <label>
        RM
        <input type="number" inputMode="decimal" min="0" step="0.5" value={price} onChange={(e) => setPrice(e.target.value)} required />
      </label>
      <label>
        ETA
        <input type="number" inputMode="numeric" min="0" step="1" value={eta} onChange={(e) => setEta(e.target.value)} required />
        min
      </label>
      <button className="primary small">{mine ? 'Update' : 'Send'}</button>
      {editing && (
        <button type="button" className="link small" onClick={() => setEditing(false)}>
          Cancel
        </button>
      )}
    </form>
  );
}
