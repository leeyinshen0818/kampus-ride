import { useState } from 'react';

const KEY = 'kampus-ride:username-banner-dismissed';

/** Nudge users without a Telegram username: contact links need one. Dismissed for this session. */
export default function UsernameBanner({ hasUsername }: { hasUsername: boolean }) {
  const [hidden, setHidden] = useState(() => sessionStorage.getItem(KEY) === '1');
  if (hasUsername || hidden) return null;
  return (
    <div className="banner">
      <span className="grow">Set a Telegram username so others can contact you.</span>
      <button
        type="button"
        className="link small"
        aria-label="Dismiss"
        onClick={() => {
          sessionStorage.setItem(KEY, '1');
          setHidden(true);
        }}
      >
        ✕
      </button>
    </div>
  );
}
