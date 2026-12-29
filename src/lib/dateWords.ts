import { localDay } from './days';

// The words and the choices behind every date box (src/components/DateField.tsx). A date is saved as it always
// was, “2027-01-02”, or empty for none; only what the teacher sees and types is in words.

const at = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const isDay = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && localDay(at(iso).getTime()) === iso;
export const plusDays = (iso: string, n: number) => { const d = at(iso); d.setDate(d.getDate() + n); return localDay(d.getTime()); };
/** The same day of another month, or its last day: 31 January and a month is 28 February. */
export function plusMonths(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number), last = new Date(y, m + n, 0, 12).getDate();
  return localDay(new Date(y, m - 1 + n, Math.min(d, last), 12).getTime());
}
const apart = (a: string, b: string) => Math.round((at(a).getTime() - at(b).getTime()) / 864e5);

/** “Fri 2 January”, with the year only when it could be mistaken (as `dayName` in days.ts). */
export function dateWords(iso: string, today = localDay()) {
  if (!isDay(iso)) return iso;
  return at(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', ...(Math.abs(apart(iso, today)) > 250 ? { year: 'numeric' } : {}) }).replace(',', '');
}
/** “Friday 2 January 2027”, for a screen reader on a day of the calendar. */
export const dateSaid = (iso: string) => at(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '');

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const monthOf = (w: string) => { const i = MONTHS.indexOf(w.slice(0, 3)); return i >= 0 && (FULL[i].startsWith(w) || w === 'sept') ? i + 1 : 0; };
const weekdayOf = (w: string) => (w.length < 3 ? -1 : DAYS.findIndex((d) => d.startsWith(w) || w === 'tues' && d === 'tuesday' || w === 'thurs' && d === 'thursday'));
const make = (y: number, m: number, d: number) => { const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return isDay(iso) ? iso : ''; };

/** Does this person write the day before the month in numbers? As the browser's own date box did. */
export function dayComesFirst(locale?: string) {
  const parts = new Intl.DateTimeFormat(locale).formatToParts(new Date(2027, 0, 2)).map((p) => p.type);
  return parts.indexOf('day') < parts.indexOf('month');
}

/** A typed date: “2 January”, “2 jan 2027”, “02/01/2027”, “2027-01-02”, “Friday”, “tomorrow”. Empty when it can't
 * be read. Without a year it is the next one, unless `max` has passed by then. `whole`: only a date with all of
 * its year, so half a date is never taken while the teacher is still typing. */
export function readDate(typed: string, { today = localDay(), dayFirst = true, max = '', whole = false }: { today?: string; dayFirst?: boolean; max?: string; whole?: boolean } = {}): string {
  const t = typed.trim().toLowerCase().replace(/[,.]+(?=\s|$)/g, ' ').replace(/\b(\d{1,2})(st|nd|rd|th)\b/g, '$1').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return whole && t.length < 10 ? '' : make(+m[1], +m[2], +m[3]);
  if (!whole) {
    if (t === 'today') return today;
    if (t === 'tomorrow') return plusDays(today, 1);
    const w = weekdayOf(t.replace(/^next /, ''));
    if (w >= 0) return plusDays(today, ((w - at(today).getDay() + 6) % 7) + 1);
  }
  let y = '', mo = 0, d = 0, weekday = -1;
  m = /^(\d{1,2})[/.\- ](\d{1,2})(?:[/.\- ](\d{4}|\d{2}))?$/.exec(t);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    [d, mo] = dayFirst ? [a, b] : [b, a];
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    y = m[3] ?? '';
  } else {
    const words = t.split(/[ /\-.]+/);
    if (weekdayOf(words[0]) >= 0 && words.length > 1) weekday = weekdayOf(words.shift()!);
    const named = words.findIndex((w) => /^[a-z]/.test(w) && monthOf(w) > 0);
    if (named < 0 || named > 1 || words.length > 3 || words.length < 2) return '';
    mo = monthOf(words[named]);
    const rest = words.filter((_, i) => i !== named);
    if (!/^\d{1,2}$/.test(rest[0]) || (rest[1] !== undefined && !/^(\d{2}|\d{4})$/.test(rest[1]))) return '';
    d = +rest[0];
    y = rest[1] ?? '';
  }
  if (y.length === 4) return make(+y, mo, d);
  if (whole) return '';
  if (y) return make(2000 + +y, mo, d);
  const now = +today.slice(0, 4);
  // The words in the box have no year: the day of the week says which one they mean.
  const all = Array.from({ length: 9 }, (_, i) => make(now - 4 + i, mo, d)).filter(Boolean);
  const near = weekday < 0 ? [] : all.filter((x) => at(x).getDay() === weekday).sort((a, b) => Math.abs(apart(a, today)) - Math.abs(apart(b, today)));
  if (near.length && Math.abs(apart(near[0], today)) <= 366) return near[0];
  const next = all.find((x) => x >= today) ?? '';
  return next && (!max || next <= max) ? next : all.filter((x) => x < today).at(-1) ?? next;
}

export type Quick = { key: string; label: string; hint?: string; day: string; /** The moment itself, when it has a time of its own. */ at?: number };
/** One-tap choices: Today, Tomorrow, the next Friday and the class's next lesson, only where they can be chosen.
 * `kind`: 'plan' for something to come, 'today' for a date that can be in the past, 'none' for no choices. */
export function quickDates({ kind = 'plan', today = localDay(), next, min = '', max = '' }: { kind?: 'plan' | 'today' | 'none'; today?: string; next?: number; min?: string; max?: string }): Quick[] {
  if (kind === 'none') return [];
  const all: Quick[] = [{ key: 'today', label: 'Today', day: today }];
  if (kind === 'plan') {
    all.push({ key: 'tomorrow', label: 'Tomorrow', day: plusDays(today, 1) });
    const friday = readDate('friday', { today });
    // Today or tomorrow is Friday: those are there already, so this is the one after.
    const day = apart(friday, today) < 2 || at(today).getDay() === 5 ? plusDays(friday, at(today).getDay() === 5 ? 0 : 7) : friday;
    all.push({ key: 'friday', label: dateWords(day, today), day });
    if (next) { const day = localDay(next); all.push({ key: 'next', label: 'Next lesson', hint: dateWords(day, today), day, at: next }); }
  }
  return all.filter((q) => (!min || q.day >= min) && (!max || q.day <= max));
}

/** The weeks a month's calendar shows, Monday first: always six, so the calendar never changes height. */
export function monthWeeks(iso: string): string[][] {
  const first = `${iso.slice(0, 7)}-01`, from = plusDays(first, -((at(first).getDay() + 6) % 7));
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => plusDays(from, w * 7 + d)));
}
export const monthName = (iso: string) => at(iso).toLocaleDateString('en-GB', { month: 'long' });
