import type { Role } from '../../../shared/types';
import { DEV_USERS, type DevUser } from '../api';

type Props = {
  role: Role | null;
  onRole: (r: Role) => void;
  devUser: DevUser | null; // null = hide switcher
  onDevUser: (u: DevUser) => void;
};

export default function Header({ role, onRole, devUser, onDevUser }: Props) {
  return (
    <header className="header">
      <div className="segmented">
        {(['passenger', 'driver'] as const).map((r) => (
          <button key={r} className={role === r ? 'on' : ''} onClick={() => onRole(r)} disabled={!role}>
            {r === 'passenger' ? 'Passenger' : 'Driver'}
          </button>
        ))}
      </div>
      {devUser && (
        <select className="dev-switch" value={devUser} onChange={(e) => onDevUser(e.target.value as DevUser)}>
          {DEV_USERS.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      )}
    </header>
  );
}
