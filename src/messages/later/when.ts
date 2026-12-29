// Times to send a message later, in the clock of the person who writes it.
const pad = (n: number) => String(n).padStart(2, '0');
const on = (d: Date, days: number, h: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, h).getTime();
const days = (a: number, b: number) => Math.round((on(new Date(b), 0, 0) - on(new Date(a), 0, 0)) / 86_400_000);

/** This evening while there is one left, tomorrow and Monday morning. */
export function quickTimes(now: number): { label: string; at: number }[] {
  const d = new Date(now), evening = on(d, 0, 18), monday = (8 - d.getDay()) % 7 || 7;
  return [
    ...(evening - now > 15 * 60_000 ? [{ label: 'This evening at 18:00', at: evening }] : []),
    { label: 'Tomorrow at 8:00', at: on(d, 1, 8) },
    ...(monday > 1 ? [{ label: 'Monday at 8:00', at: on(d, monday, 8) }] : []),
  ];
}
/** “today at 18:00”, “tomorrow at 8:00”, “Monday at 8:00”, “12 January at 8:00”. */
export function whenLine(at: number, now: number): string {
  const d = new Date(at), n = days(now, at), time = `${d.getHours()}:${pad(d.getMinutes())}`;
  const day = n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 1 && n < 7 ? d.toLocaleDateString('en-GB', { weekday: 'long' })
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });
  return `${day} at ${time}`;
}
/** For the day and time field. */
export const forField = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** Why this can't be the time, or ''. A year ahead is the most (firestore.rules). */
export const wrongTime = (at: number, now: number) => (!(at > now + 30_000) ? 'Choose a time in the future.' : at > now + 365 * 86_400_000 ? 'Choose a time in the next year.' : '');
