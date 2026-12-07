import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedRequest, MeResponse, NewRequestBody, RegisterBody, Role } from '../../shared/types';
import { Api, ApiError, errorMessage, getDevUser, setDevUser, type DevUser } from './api';
import Composer from './components/Composer';
import Header from './components/Header';
import RegisterSheet from './components/RegisterSheet';
import RequestCard, { type Act } from './components/RequestCard';
import { insideTelegram, requestWriteAccess } from './telegram';

const POLL_MS = 4000;
const WRITE_ACCESS_DENIED_KEY = 'kampus-ride:write-access-denied';

/** Don't swap the list under the user while they type (offer inputs, composer). */
const isTyping = () => {
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
};

export default function App() {
  const [devMode, setDevMode] = useState(false);
  const [devUser, setDevUserState] = useState<DevUser>(getDevUser);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [feed, setFeed] = useState<FeedRequest[] | null>(null);
  const [sheet, setSheet] = useState<'composer' | 'register' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const seq = useRef(0); // drops stale responses (e.g. after switching dev user)
  const askedWriteAccess = useRef(false);

  const showError = useCallback((e: unknown) => setToast(errorMessage(e)), []);

  const loadFeed = useCallback(async () => {
    const n = ++seq.current;
    const f = await Api.feed();
    if (n === seq.current) setFeed(f.requests);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [m] = await Promise.all([Api.me(), loadFeed()]);
      setMe(m);
      setFatal(null);
    } catch (e) {
      setFatal(errorMessage(e));
    }
  }, [loadFeed]);

  useEffect(() => {
    Api.health()
      .then((h) => setDevMode(h.dev_mode))
      .catch(() => setDevMode(false));
  }, []);

  useEffect(() => {
    loadAll();
  }, [devUser, loadAll]);

  // Poll while visible; refresh immediately when the tab comes back.
  useEffect(() => {
    const tick = () => {
      if (!document.hidden && !isTyping()) loadFeed().catch(() => {});
    };
    const id = setInterval(tick, POLL_MS);
    const onVis = () => !document.hidden && tick();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [loadFeed]);

  // Inside Telegram: ask once for permission to receive bot PMs (ride notifications).
  useEffect(() => {
    if (!insideTelegram || !me || me.user.bot_started || askedWriteAccess.current) return;
    if (localStorage.getItem(WRITE_ACCESS_DENIED_KEY)) return;
    askedWriteAccess.current = true;
    requestWriteAccess().then((allowed) => {
      if (allowed) Api.writeAccess().then(setMe, () => {});
      else localStorage.setItem(WRITE_ACCESS_DENIED_KEY, '1');
    });
  }, [me]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const act: Act = useCallback(
    async (fn) => {
      let ok = true;
      try {
        await fn();
      } catch (e) {
        ok = false;
        showError(e);
      }
      await loadFeed().catch(() => {});
      return ok;
    },
    [loadFeed, showError],
  );

  async function switchRole(role: Role) {
    if (!me || role === me.user.role) return;
    if (role === 'driver' && !me.driver) return setSheet('register');
    try {
      setMe(await Api.setRole(role));
      await loadFeed();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'driver_not_registered') setSheet('register');
      else showError(e);
    }
  }

  function switchDevUser(u: DevUser) {
    setDevUser(u);
    setDevUserState(u);
    setMe(null);
    setFeed(null);
    setSheet(null);
  }

  async function register(b: RegisterBody) {
    try {
      const m = await Api.register(b);
      setMe(m);
      if (!m.driver?.approved) setToast('Registered — waiting for admin approval');
      await loadFeed();
      return true;
    } catch (e) {
      showError(e);
      return false;
    }
  }

  async function createRequest(b: NewRequestBody) {
    const ok = await act(() => Api.createRequest(b));
    if (ok) Api.me().then(setMe, () => {}); // refresh last_request
    return ok;
  }

  const pinned = feed?.filter((r) => r.status === 'confirmed') ?? [];
  const open = feed?.filter((r) => r.status !== 'confirmed') ?? [];

  return (
    <div className="app">
      <Header
        role={me?.user.role ?? null}
        onRole={switchRole}
        devUser={devMode && !insideTelegram ? devUser : null}
        onDevUser={switchDevUser}
      />
      <div className="map-placeholder">Map — M3</div>

      <main className="feed">
        {fatal ? (
          <div className="empty">{fatal}</div>
        ) : !me || !feed ? (
          <div className="empty">Loading…</div>
        ) : (
          <>
            {pinned.length > 0 && (
              <>
                <h2 className="feed-title">My rides</h2>
                {pinned.map((r) => (
                  <RequestCard key={r.id} item={r} me={me} act={act} />
                ))}
                <h2 className="feed-title">Requests</h2>
              </>
            )}
            {open.length === 0 && <div className="empty">No open requests right now.</div>}
            {open.map((r) => (
              <RequestCard key={r.id} item={r} me={me} act={act} />
            ))}
          </>
        )}
      </main>

      {me?.user.role === 'passenger' && (
        <footer className="bottombar">
          <button className="primary wide" onClick={() => setSheet('composer')}>
            New request
          </button>
        </footer>
      )}

      {sheet === 'composer' && me && (
        <Composer last={me.last_request} hasUsername={!!me.user.username} onSubmit={createRequest} onClose={() => setSheet(null)} />
      )}
      {sheet === 'register' && me && (
        <RegisterSheet driver={me.driver} hasUsername={!!me.user.username} onSubmit={register} onClose={() => setSheet(null)} />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
