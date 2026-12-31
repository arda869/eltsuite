import { plural } from './count';
import { said } from './said';
// Days as the person reading sees them, on their own clock. A day is not always 24 hours: when the clocks change
// it has 23 or 25. So days are counted from midnight to midnight, never by taking hours off.

export const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
/** How many days from the day of `a` to the day of `b`: 0 the same day, 1 the next, -1 the one before. */
export const dayDiff = (a: number, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / 864e5);
/** A day as date fields and course dates have it, “2026-03-29”. toISOString() has the day in Greenwich, not here. */
export function localDay(t: number = Date.now()) {
  const d = new Date(t), two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
/** “Today”, “Yesterday”, or nothing for another day. */
export const nearDay = (t: number, now = Date.now()) => ({ 0: 'Today', 1: 'Yesterday' })[dayDiff(t, now)] ?? '';
/** The day of a lesson or a deadline: “Today”, “Tomorrow”, “Yesterday”, or “Wed 10 March” (the year only when it could be mistaken). */
export function dayName(t: number, now = Date.now()) {
  const near = ({ [-1]: 'Yesterday', 0: 'Today', 1: 'Tomorrow' } as Record<number, string>)[dayDiff(now, t)];
  return near ?? said(t, { weekday: 'short', day: 'numeric', month: 'long', ...(Math.abs(t - now) > 250 * 86400000 ? { year: 'numeric' } : {}) }).replace(',', '');
}
export const time = (t: number) => said(t, { hour: '2-digit', minute: '2-digit' });
/** “Today, 18:00”, “Wed 10 March, 18:00”: how every page says when something is. */
export const dayAndTime = (t: number, now = Date.now()) => `${dayName(t, now)}, ${time(t)}`;
/** “5 min ago”, “3 h ago”, “1 day ago”: how long since a person was last here. */
export const agoShort = (ms?: number, now = Date.now()) => {
  if (!ms) return '';
  const m = Math.floor((now - ms) / 60000);
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${plural(Math.floor(m / 1440), 'day')} ago`;
};
/** “yesterday” or “3 days ago”, for a moment at least a day old. 47 hours can be the day before yesterday. */
export const daysAgo = (t: number, now = Date.now()) => { const d = Math.max(1, dayDiff(t, now)); return d === 1 ? 'yesterday' : `${d} days ago`; };
