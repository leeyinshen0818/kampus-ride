/** Time display/input helpers shared by worker (bot messages) and web. Malaysia is UTC+8 all year (no DST). */
const TZ = 'Asia/Kuala_Lumpur';
const KL_OFFSET_S = 8 * 60 * 60;

const timeFmt = new Intl.DateTimeFormat('en-MY', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
const dateFmt = new Intl.DateTimeFormat('en-MY', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });

/** e.g. "3:30 pm". */
export function formatClock(unix: number): string {
  return timeFmt.format(unix * 1000);
}

/** e.g. "just now", "2 min ago", "3 h ago". */
export function formatAgo(unix: number, nowS = Math.floor(Date.now() / 1000)): string {
  const s = Math.max(0, nowS - unix);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return dateFmt.format(unix * 1000);
}

/** "YYYY-MM-DD" of a unix time in KL. */
function klDate(unix: number): string {
  return new Date((unix + KL_OFFSET_S) * 1000).toISOString().slice(0, 10);
}

/** e.g. "Today, 3:30 pm", "Tomorrow, 8:00 am", "Wed 10 Dec, 9:15 am". */
export function formatDepart(unix: number): string {
  const now = Math.floor(Date.now() / 1000);
  const d = klDate(unix);
  const day = d === klDate(now) ? 'Today' : d === klDate(now + 86400) ? 'Tomorrow' : dateFmt.format(unix * 1000);
  return `${day}, ${timeFmt.format(unix * 1000)}`;
}

/** KL date ("YYYY-MM-DD") + time ("HH:MM") from <input>s -> unix seconds. */
export function klInputsToUnix(date: string, time: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return Date.UTC(y, m - 1, d, hh, mm) / 1000 - KL_OFFSET_S;
}

/** unix seconds -> KL { date, time } strings for <input>s. */
export function unixToKlInputs(unix: number): { date: string; time: string } {
  const iso = new Date((unix + KL_OFFSET_S) * 1000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** Default depart time: next 15-min slot at least 20 min from now. */
export function defaultDepart(): number {
  const slot = 15 * 60;
  return Math.ceil((Date.now() / 1000 + 20 * 60) / slot) * slot;
}
