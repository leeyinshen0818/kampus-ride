import { useState, type FormEvent } from 'react';
import { MAX_PAX, type NewRequestBody, type Places } from '../../../shared/types';
import { defaultDepart, klInputsToUnix, unixToKlInputs } from '../../../shared/time';
import Sheet from './Sheet';
import UsernameBanner from './UsernameBanner';

type Props = {
  last: Places | null;
  hasUsername: boolean;
  onSubmit: (b: NewRequestBody) => Promise<boolean>;
  onClose: () => void;
};

export default function Composer({ last, hasUsername, onSubmit, onClose }: Props) {
  const init = unixToKlInputs(defaultDepart());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(init.date);
  const [time, setTime] = useState(init.time);
  const [pax, setPax] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await onSubmit({
      from_label: from,
      to_label: to,
      depart_at: klInputsToUnix(date, time),
      pax,
      note: note || null,
    });
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Sheet title="New request" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <UsernameBanner hasUsername={hasUsername} />
        {last && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setFrom(last.from_label);
              setTo(last.to_label);
            }}
          >
            Same as last time: {last.from_label} → {last.to_label}
          </button>
        )}
        <label>
          From
          <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="e.g. KTDI" maxLength={100} required />
        </label>
        <label>
          To
          <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="e.g. JB Sentral" maxLength={100} required />
        </label>
        <div className="row">
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label>
            Time
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
          </label>
          <label className="narrow">
            Pax
            <select value={pax} onChange={(e) => setPax(Number(e.target.value))}>
              {Array.from({ length: MAX_PAX }, (_, i) => i + 1).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 2 big luggage" maxLength={200} />
        </label>
        <button className="primary" disabled={busy}>
          Post request
        </button>
      </form>
    </Sheet>
  );
}
