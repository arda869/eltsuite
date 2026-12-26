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
/** “yesterday” or “3 days ago”, for a moment at least a day old. 47 hours can be the day before yesterday. */
export const daysAgo = (t: number, now = Date.now()) => { const d = Math.max(1, dayDiff(t, now)); return d === 1 ? 'yesterday' : `${d} days ago`; };
