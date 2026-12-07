import { useEffect, useState } from 'react';
import { api, DEV_USERS, getDevUser, setDevUser, type DevUser } from './api';
import { insideTelegram } from './telegram';

type Health = { ok: boolean; dev_mode: boolean; now: number };

export default function App() {
  const [devMode, setDevMode] = useState(false);
  const [devUser, setDevUserState] = useState<DevUser>(getDevUser());
  const [me, setMe] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Health>('/api/health')
      .then((h) => setDevMode(h.dev_mode))
      .catch(() => setDevMode(false));
  }, []);

  useEffect(() => {
    setError(null);
    api('/api/me')
      .then(setMe)
      .catch((e: Error) => {
        setMe(null);
        setError(e.message);
      });
  }, [devUser]);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 16 }}>
      <h1 style={{ fontSize: 20, margin: '0 0 12px' }}>Kampus Ride</h1>

      {devMode && !insideTelegram && (
        <label style={{ display: 'block', marginBottom: 12, fontSize: 13 }}>
          Dev user:{' '}
          <select
            value={devUser}
            onChange={(e) => {
              const u = e.target.value as DevUser;
              setDevUser(u);
              setDevUserState(u);
            }}
          >
            {DEV_USERS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
      )}

      {error ? (
        <p style={{ color: 'crimson' }}>Error: {error}</p>
      ) : (
        <pre style={{ fontSize: 12, background: '#f4f4f4', padding: 12, overflow: 'auto' }}>
          {me ? JSON.stringify(me, null, 2) : 'Loading…'}
        </pre>
      )}
    </main>
  );
}
