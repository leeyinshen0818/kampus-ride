import { useEffect, useState, type FormEvent } from 'react';
import { DRIVER_MESSAGE_MAX, RIDE_ETA_MAX_MIN, type FeedRequest, type MeResponse, type Offer } from '../../../shared/types';
import { formatAgo, formatClock, formatDepart } from '../../../shared/time';
import { Api } from '../api';
import { ask, openContact } from '../telegram';
import OfferLine, { type Act } from './OfferLine';

type Props = { item: FeedRequest; me: MeResponse; act: Act };

const ETA_PRESETS = [5, 10, 15];
const MESSAGE_CHIPS = ['On the way', "I'm here", 'Running late', "Can't find you"];

/** Current unix seconds, re-rendering every `everyMs`. */
function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** Confirmed ride, as seen by its passenger or its accepted driver. */
export default function RideView({ item, me, act }: Props) {
  const ride = item.confirmed_offer as Offer;
  const isDriver = ride.driver.telegram_id === me.user.telegram_id;
  const now = useNow(30_000);

  return (
    <div className="section">
      <div className="ride-status">{statusLine(item, now, isDriver)}</div>

      {isDriver ? (
        <DriverControls item={item} act={act} />
      ) : (
        <>
          <OfferLine offer={ride} showEta={false} />
          {item.driver_message && (
            <div className="driver-msg">
              “{item.driver_message}”
              {item.driver_message_at && <span className="hint"> · {formatAgo(item.driver_message_at, now)}</span>}
            </div>
          )}
        </>
      )}

      <div className="actions">
        <button className="secondary small" onClick={() => openContact(isDriver ? item.passenger : ride.driver)}>
          {isDriver ? 'Contact passenger' : 'Contact driver'}
        </button>
        {isDriver ? (
          <button className="danger small" onClick={async () => (await ask('Cancel this ride?')) && act(() => Api.driverCancel(item.id))}>
            Cancel ride
          </button>
        ) : (
          <button className="danger small" onClick={async () => (await ask('Cancel this ride?')) && act(() => Api.cancelRequest(item.id))}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

function statusLine(item: FeedRequest, now: number, isDriver: boolean): string {
  const eta = item.driver_eta_at;
  if (eta) {
    const mins = Math.ceil((eta - now) / 60);
    if (mins <= 0) return isDriver ? 'You should be at pickup now' : 'Driver should be here';
    return `${isDriver ? 'Arriving' : 'Driver is coming · arrives'} in ${mins} min (${formatClock(eta)})`;
  }
  const when = formatDepart(item.depart_at);
  return `Confirmed · pickup ${when.startsWith('Today, ') ? `at ${when.slice(7)}` : when}`;
}

/** Accepted driver: set ETA, post the latest message. */
function DriverControls({ item, act }: { item: FeedRequest; act: Act }) {
  const [eta, setEta] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function update(body: { eta_min?: number; message?: string }) {
    setBusy(true);
    const ok = await act(() => Api.rideUpdate(item.id, body));
    setBusy(false);
    return ok;
  }

  async function sendEta(e: FormEvent) {
    e.preventDefault();
    if (await update({ eta_min: Number(eta) })) setEta('');
  }

  async function sendMsg(e: FormEvent) {
    e.preventDefault();
    if (await update({ message: msg })) setMsg('');
  }

  return (
    <>
      {item.driver_message && (
        <div className="hint">
          Your last message: “{item.driver_message}”{item.driver_message_at && ` · ${formatAgo(item.driver_message_at)}`}
        </div>
      )}

      <form className="inline-form" onSubmit={sendEta}>
        <span className="hint">ETA</span>
        {ETA_PRESETS.map((m) => (
          <button key={m} type="button" className="chip" disabled={busy} onClick={() => update({ eta_min: m })}>
            {m} min
          </button>
        ))}
        <input
          type="number"
          inputMode="numeric"
          min="1"
          max={RIDE_ETA_MAX_MIN}
          placeholder="min"
          value={eta}
          onChange={(e) => setEta(e.target.value)}
          className="narrow-input"
        />
        <button className="primary small" disabled={busy || !eta}>
          Set
        </button>
      </form>

      <div className="chips">
        {MESSAGE_CHIPS.map((m) => (
          <button key={m} type="button" className="chip" disabled={busy} onClick={() => update({ message: m })}>
            {m}
          </button>
        ))}
      </div>
      <form className="inline-form" onSubmit={sendMsg}>
        <input
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="Message to passenger"
          maxLength={DRIVER_MESSAGE_MAX}
        />
        <button className="primary small" disabled={busy || !msg.trim()}>
          Send
        </button>
      </form>
    </>
  );
}
