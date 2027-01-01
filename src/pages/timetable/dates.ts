import { said } from '../../lib/said';
import type { ShortcutId } from '../../lib/shortcutTable';
// Dates for the timetable, in the viewer's own clock. Days start at midnight; minutes are set
// with setHours so a day with a clock change still lands on the right wall-clock time.

import { dayDiff, startOfDay } from '../../lib/days';

export const DAY = 864e5;
export const SNAP = 15; // minutes
export type View = 'day' | 'three-days' | 'week' | 'month' | 'schedule';
export const VIEWS: { k: View; label: string; key?: ShortcutId }[] = [
  { k: 'day', label: 'Day', key: 'day' },
  { k: 'three-days', label: '3 days' },
  { k: 'week', label: 'Week', key: 'week' },
  { k: 'month', label: 'Month', key: 'month' },
  { k: 'schedule', label: 'Schedule' },
];
const SCHEDULE_DAYS = 28;

export { dayDiff, startOfDay };
export const addDays = (t: number, n: number) => {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return d.getTime();
};
export const addMonths = (t: number, n: number) => {
  const d = new Date(startOfDay(t));
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d.getTime();
};
export const mondayOf = (t: number) => {
  const d = new Date(startOfDay(t));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
};
export const monthStart = (t: number) => {
  const d = new Date(startOfDay(t));
  d.setDate(1);
  return d.getTime();
};
export const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
export const isToday = (t: number) => sameDay(t, Date.now());
export const minutesOf = (t: number) => {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
};
// A wall-clock time on a day: setHours copes with minutes past 60 and with clock changes.
export const atMinutes = (day: number, mins: number) => {
  const d = new Date(startOfDay(day));
  d.setHours(0, mins, 0, 0);
  return d.getTime();
};
export const snap = (mins: number, to = SNAP) => Math.round(mins / to) * to;
export const snapDown = (mins: number, to = SNAP) => Math.floor(mins / to) * to;

// The days a view shows, and the time it covers. `free`: a week a finger left where it is, from any day.
export function span(view: View, anchor: number, free = false) {
  if (view === 'three-days') {
    const from = startOfDay(anchor);
    return { from, to: addDays(from, 3), days: Array.from({ length: 3 }, (_, i) => addDays(from, i)) };
  }
  if (view === 'day') {
    const from = startOfDay(anchor);
    return { from, to: addDays(from, 1), days: [from] };
  }
  if (view === 'week') {
    const from = free ? startOfDay(anchor) : mondayOf(anchor);
    return { from, to: addDays(from, 7), days: Array.from({ length: 7 }, (_, i) => addDays(from, i)) };
  }
  if (view === 'month') {
    const first = monthStart(anchor);
    const from = mondayOf(first);
    const inMonth = new Date(new Date(first).getFullYear(), new Date(first).getMonth() + 1, 0).getDate();
    const rows = Math.ceil((dayDiff(from, first) + inMonth) / 7);
    return { from, to: addDays(from, rows * 7), days: Array.from({ length: rows * 7 }, (_, i) => addDays(from, i)) };
  }
  const from = startOfDay(anchor);
  return { from, to: addDays(from, SCHEDULE_DAYS), days: Array.from({ length: SCHEDULE_DAYS }, (_, i) => addDays(from, i)) };
}
export function step(view: View, anchor: number, dir: number) {
  if (view === 'three-days') return addDays(anchor, 3 * dir);
  if (view === 'day') return addDays(anchor, dir);
  if (view === 'week') return addDays(anchor, 7 * dir);
  if (view === 'month') return addMonths(anchor, dir);
  return addDays(anchor, SCHEDULE_DAYS * dir);
}
/** How many months from the month of `a` to the month of `b`. */
export const monthDiff = (a: number, b: number) => { const x = new Date(a), y = new Date(b); return (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth(); };
const f = (t: number, o: Intl.DateTimeFormatOptions) => said(t, o);
// On the smallest phones a range is on two lines, and only between its dates: a day stays with its month, and the dash with the first.
const whole = (range: string) => range.replace(/(\d) (?=\p{L})/gu, '$1\u00a0').replace(/\s–/, '\u00a0–');
// The heading for what is on screen.
export function spanTitle(view: View, anchor: number, short = false, free = false) {
  const { from, to } = span(view, anchor, free);
  // A narrow screen has no room for a year beside a date. Within half a year nobody needs it; further away it is on a line of its own.
  const far = Math.abs(anchor - Date.now()) > 183 * 864e5 ? `\n${new Date(anchor).getFullYear()}` : '';
  if (view === 'day') return short ? f(anchor, { weekday: 'short', day: 'numeric', month: 'short' }) + far : f(anchor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (view === 'month') return f(anchor, { month: 'long', year: 'numeric' });
  const last = addDays(to, -1);
  // Nor for two years: the days under it say which.
  if (short && new Date(from).getFullYear() !== new Date(last).getFullYear()) return whole(`${f(from, { day: 'numeric', month: 'short' })} – ${f(last, { day: 'numeric', month: 'short' })}`);
  if (short) return whole(new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).formatRange(new Date(from), new Date(last))) + far;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).formatRange(new Date(from), new Date(last));
}
export const longDay = (t: number) => f(t, { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDay = (t: number) => f(t, { weekday: 'short', day: 'numeric', month: 'short' });
const tf = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
export const clock = (t: number) => tf.format(new Date(t));
// Past midnight only the times: the browser would put both dates in, in figures.
export const clockRange = (a: number, b: number) => (sameDay(a, b) ? tf.formatRange(new Date(a), new Date(b)) : `${tf.format(new Date(a))}–${tf.format(new Date(b))}`);
export const hourLabel = (h: number) => said(new Date(2020, 0, 1, h), { hour: 'numeric' });
export function lengthText(mins: number) {
  if (mins < 60) return `${mins} min`;
  return mins % 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins / 60} h`;
}
// The time a class usually starts, in minutes from midnight: what it has most often on this weekday, or on
// any day when it has none on this one; the latest of two that are as common. Nothing when it has no times
// yet, or already has that one on the day.
export function usualMinutes(starts: number[], day: number): number | undefined {
  const same = starts.filter((t) => new Date(t).getDay() === new Date(day).getDay());
  const many = new Map<number, { n: number; last: number }>();
  for (const t of same.length ? same : starts) {
    const m = minutesOf(t), had = many.get(m);
    many.set(m, { n: (had?.n ?? 0) + 1, last: Math.max(had?.last ?? 0, t) });
  }
  const best = [...many].sort(([, a], [, b]) => b.n - a.n || b.last - a.last)[0]?.[0];
  return best === undefined || starts.includes(atMinutes(day, best)) ? undefined : best;
}
const FIRST_HOUR = 8, LAST_HOUR = 20; // when classes ordinarily start
// The time a new session is offered: the class's usual one, or 9 in the morning. Today it is still to come: the
// usual time, or the next whole hour a class could start; with none left, tomorrow.
export function niceStart(day: number, usual: (day: number) => number | undefined = () => undefined, now = Date.now()) {
  const own = usual(day);
  if (!sameDay(day, now)) return atMinutes(day, own ?? 9 * 60);
  if (own !== undefined && atMinutes(day, own) > now) return atMinutes(day, own);
  const hour = Math.max(FIRST_HOUR, new Date(now).getHours() + 1);
  if (own === undefined && hour <= LAST_HOUR) return atMinutes(day, hour * 60);
  const next = addDays(startOfDay(day), 1);
  return atMinutes(next, usual(next) ?? 9 * 60);
}
/** The lengths a session can be given. */
export const MINS = [15, 30, 45, 60, 75, 90, 120, 150, 180];
