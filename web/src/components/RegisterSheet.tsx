import { useState, type FormEvent } from 'react';
import type { Driver, RegisterBody } from '../../../shared/types';
import Sheet from './Sheet';
import UsernameBanner from './UsernameBanner';

type Props = {
  driver: Driver | null;
  hasUsername: boolean;
  onSubmit: (b: RegisterBody) => Promise<boolean>;
  onClose: () => void;
};

export default function RegisterSheet({ driver, hasUsername, onSubmit, onClose }: Props) {
  const [f, setF] = useState<RegisterBody>({
    plate: driver?.plate ?? '',
    car_model: driver?.car_model ?? '',
    car_colour: driver?.car_colour ?? '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof RegisterBody) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (await onSubmit(f)) onClose();
    setBusy(false);
  }

  return (
    <Sheet title="Register as driver" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <UsernameBanner hasUsername={hasUsername} />
        <label>
          Plate number
          <input value={f.plate} onChange={set('plate')} placeholder="JQR 1234" maxLength={15} required />
        </label>
        <label>
          Car model
          <input value={f.car_model} onChange={set('car_model')} placeholder="Perodua Myvi" maxLength={40} required />
        </label>
        <label>
          Colour
          <input value={f.car_colour} onChange={set('car_colour')} placeholder="White" maxLength={20} required />
        </label>
        <p className="hint">An admin must approve your account before you can make offers.</p>
        <button className="primary" disabled={busy}>
          Save
        </button>
      </form>
    </Sheet>
  );
}
