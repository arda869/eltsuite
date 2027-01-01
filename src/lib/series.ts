import { eachTime, MAX_TIMES, nthDay, nthOf, repeatOf, timeAt, type Repeat } from './repeat';
import { fromWall, localZone, validZone, wallOf } from './tz';

// Changing every time of a repeating session: where it starts afterwards, on which days it repeats, and
// which of its times stay taken out. Session.skip holds numbers in the series, and a change renumbers it,
// so what was taken out is followed by its date.
type Series = { start: number; tz?: string; weeks?: number; repeat?: Repeat | null; skip?: number[] };
type Moved = { start: number; repeat: Repeat | null; skip: number[] };

const DAY = 864e5;
const zone = (s: Series) => (s.tz && validZone(s.tz) ? s.tz : localZone());
const dayNo = (t: number, tz: string) => { const w = wallOf(t, tz); return Math.floor(Date.UTC(w.y, w.mo - 1, w.d) / DAY); };
const ymd = (n: number) => { const d = new Date(n * DAY); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const weekday = (n: number) => new Date(n * DAY).getUTCDay();
const wrap = (n: number) => (((n % 7) + 7) % 7);
/** The way from one weekday to another: at most three days either way. */
const small = (days: number) => wrap(days + 3) - 3;

/** The first time it really happens: the first that isn’t taken out. */
export function firstTime(s: Series): number | null {
  let out: number | null = null;
  eachTime(s, zone(s), (i, t) => (s.skip?.includes(i) ? undefined : ((out = t), false)));
  return out;
}

/** A series in two at its time number `week`: what was before it, and the same times from it on, numbered from 0 again. */
export function cutSeries(s: Series, week: number): { before: Pick<Moved, 'repeat' | 'skip'>; after: Moved } {
  const { until: _u, count, ...rule } = repeatOf(s)!, skip = s.skip ?? [];
  const left = rule.end === 'count' ? { count: Math.max(1, Math.min(MAX_TIMES, count ?? 1) - week) } : rule.end === 'until' ? { until: _u } : {};
  return {
    before: { repeat: { ...rule, end: 'count', count: week }, skip: skip.filter((i) => i < week) },
    after: { start: timeAt(s, zone(s), week) ?? s.start, repeat: { ...rule, ...left }, skip: skip.filter((i) => i >= week).map((i) => i - week) },
  };
}

// by: how many days a weekly time moved; only: just the times on this weekday did.
function keepSkips(was: Series, now: Series, by: number, only?: number): number[] {
  const a = repeatOf(was), b = repeatOf(now);
  if (!was.skip?.length || !a || !b) return [];
  const ztA = zone(was), ztB = zone(now);
  const last = Math.max(...was.skip);
  const days: number[] = [];
  eachTime(was, ztA, (i, t) => { if (was.skip!.includes(i)) days.push(dayNo(t, ztA)); return i < last; });
  // A monthly one has one time a month, a yearly one a year: that one stays out, whatever its day is now.
  const monthly = a.freq === b.freq && (b.freq === 'month' || b.freq === 'year');
  const mark = (n: number) => { const x = ymd(n); return monthly ? (b.freq === 'year' ? x.y : x.y * 12 + x.mo) : n; };
  const out = new Set(days.map((n) => mark(b.freq === 'week' && a.freq === 'week' && (only === undefined || weekday(n) === only) ? n + by : n)));
  const end = Math.max(...days) + 7;
  const skip: number[] = [];
  eachTime(now, ztB, (i, t) => { const n = dayNo(t, ztB); if (out.has(mark(n))) skip.push(i); return monthly || n <= end; });
  return skip;
}

const plusDays = (key: string, n: number) => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

/** One time was dragged from a to b, and all of them go the same way: the days it repeats on and its last day too. */
export function dragSeries(s: Series, a: number, b: number): Moved {
  const tz = zone(s), r = repeatOf(s);
  const by = dayNo(b, tz) - dayNo(a, tz);
  const from = startOf(s, a, b, tz, r, true);
  if (!r) return { start: from, repeat: null, skip: [] };
  const repeat: Repeat = { ...r, ...(r.freq === 'week' && r.days?.length ? { days: r.days.map((d) => wrap(d + by)).sort((x, y) => x - y) } : {}), ...(r.end === 'until' && r.until ? { until: plusDays(r.until, by) } : {}) };
  const start = timeAt({ start: from, repeat }, tz, 0) ?? from;
  return { start, repeat, skip: keepSkips(s, { start, repeat, tz }, small(by)) };
}

/** Every time was changed in the form, opened on the time at `a`: it now happens at `b`, by this rule. */
export function editSeries(s: Series, a: number, b: number, repeat: Repeat | null, tz: string): Moved {
  if (!repeat) return { start: b, repeat: null, skip: [] };
  const from = startOf(s, a, b, tz, repeat, false);
  const start = timeAt({ start: from, repeat }, tz, 0) ?? from;
  const was = dayNo(a, zone(s));
  return { start, repeat, skip: keepSkips(s, { start, repeat, tz }, small(dayNo(b, tz) - was), weekday(was)) };
}

// Where the series starts when its time at a goes to b. Its earlier times stay in it.
function startOf(s: Series, a: number, b: number, tz: string, r: Repeat | null, whole: boolean) {
  const zs = zone(s);
  const na = dayNo(a, zs), nb = dayNo(b, tz), n0 = dayNo(s.start, zs);
  const { h, mi } = wallOf(b, tz);
  if (r?.freq === 'month' || r?.freq === 'year') {
    const A = ymd(na), B = ymd(nb), S = ymd(n0);
    const nth = nthOf(B).n;
    for (let m = S.y * 12 + S.mo - 1 + (B.y * 12 + B.mo - (A.y * 12 + A.mo)), k = 0; k < 60; m++, k++) {
      const y = Math.floor(m / 12), mo = (m % 12) + 1;
      const d = r.by === 'nth' ? nthDay(y, mo, weekday(nb), nth) : r.by === 'last' ? nthDay(y, mo, weekday(nb), -1) : B.d <= new Date(Date.UTC(y, mo, 0)).getUTCDate() ? B.d : 0;
      if (d) return fromWall({ y, mo, d, h, mi }, tz);
    }
  }
  const by = nb - na;
  // In the form only the day that was changed moves: a class on Monday and Wednesday keeps its Wednesdays.
  const n = whole || r?.freq !== 'week' || weekday(n0) === weekday(na) ? n0 + by : n0 + by - small(by);
  return fromWall({ ...ymd(n), h, mi }, tz);
}

/** The days of a weekly rule after its date goes to another day: that day goes with it, the others stay. */
export function followDay(days: number[], from: string, to: string): number[] {
  const wd = (key: string) => new Date(key + 'T00:00:00Z').getUTCDay();
  const a = wd(from), b = wd(to);
  if (Number.isNaN(b) || a === b || days.includes(b)) return days;
  return [...(days.length === 1 ? [] : days.filter((d) => d !== a)), b].sort((x, y) => x - y);
}
