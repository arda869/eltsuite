import { said } from './said';
import { cityOf, fromWall, localZone, sameClock, wallOf } from './tz';

// “Tell the class”: what changed in a class's times, and a message to its learners about it. Nothing is saved. The times
// before the first change are set against the times now, so several quick changes make one message, always with the latest
// times, and a change that was undone isn't in it.

export type ClassTime = { start: number; end: number; online: boolean; place: string; tz: string };
export type ClassNews = { gone: ClassTime[]; came: ClassTime[]; other: ClassTime[]; /** What was at those times before. */ was: ClassTime[]; now: ClassTime[]; until: number };
const DAY = 864e5, minute = (t: ClassTime) => Math.floor(t.start / 60000);
const where = (t: ClassTime) => (t.online ? 'online' : t.place);
/** How far ahead we look: a series without an end goes on past it. */
export const AHEAD = 364 * DAY;

/** What the learners don't know yet, or nothing. Only what is still to come counts. */
export function classNews(before: ClassTime[], now: ClassTime[], until: number, at = Date.now()): ClassNews | null {
  const ahead = (l: ClassTime[]) => l.filter((t) => t.start > at && t.start < until).sort((a, b) => a.start - b.start);
  const was = ahead(before), is = ahead(now), old = new Map(was.map((t) => [minute(t), t])), fresh = new Map(is.map((t) => [minute(t), t]));
  const gone = was.filter((t) => !fresh.has(minute(t))), came = is.filter((t) => !old.has(minute(t)));
  const other = is.filter((t) => { const o = old.get(minute(t)); return o && (o.online !== t.online || where(o) !== where(t)); });
  return gone.length || came.length || other.length ? { gone, came, other, was: other.map((t) => old.get(minute(t))!), now: is, until } : null;
}

const list = (w: string[]) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);
const WEEK = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const words = (tz: string) => {
  const clock = (t: number) => said(t, { timeZone: tz, hour: '2-digit', minute: '2-digit' });
  const date = (t: number) => said(t, { timeZone: tz, day: 'numeric', month: 'long', ...(t - Date.now() > 250 * DAY ? { year: 'numeric' } : {}) });
  const day = (t: number, short = false) => `${said(t, { timeZone: tz, weekday: short ? 'short' : 'long' })} ${date(t)}`;
  return { clock, date, day };
};
/** Most dates that are said one by one. */
const MOST = 12;
/** “on Wednesday 17 March at 18:00”, a few dates, or “on Wednesdays at 18:00, from 17 March to 2 June”.
 *  missed: whether a week that isn't in the list has to be said (`except`), or leaves only the list of dates. */
function when(l: ClassTime[], tz: string, until: number, missed: (t: number) => boolean, except: boolean): string {
  const { clock, date, day } = words(tz);
  if (l.length === 1) return `on ${day(l[0].start)} at ${clock(l[0].start)}`;
  const weekly = l.length > 4 ? regular(l, tz, until, missed, except) : '';
  if (weekly) return weekly;
  const some = l.slice(0, MOST).map((t) => t.start), one = some.every((t) => clock(t) === clock(some[0])), more = l.length > MOST ? ', and the ones after that' : '';
  return `on ${one ? `${list(some.map((t) => day(t, true)))} at ${clock(some[0])}` : list(some.map((t) => `${day(t, true)} at ${clock(t)}`))}${more}`;

  function regular(all: ClassTime[], tz: string, until: number, missed: (t: number) => boolean, except: boolean) {
    const rows = new Map<string, { n: number; t: number; w: ReturnType<typeof wallOf> }[]>();
    for (const { start: t } of all) { const w = wallOf(t, tz), n = Date.UTC(w.y, w.mo - 1, w.d) / DAY, key = `${(n + 4) % 7} ${clock(t)}`; rows.set(key, [...(rows.get(key) ?? []), { n, t, w }]); }
    const gaps = [...rows.values()].flatMap((r) => r.slice(1).map((x, i) => x.n - r[i].n));
    const every = Math.min(...gaps), first = all[0].start, last = all[all.length - 1].start;
    if ((every !== 7 && every !== 14) || gaps.some((g) => g % every)) return '';
    if ([...rows.values()].some((r) => r[0].t - first >= every * DAY || last - r[r.length - 1].t >= every * DAY)) return '';
    const out = [...rows.values()].flatMap((r) => r.slice(1).flatMap((x, i) => Array.from({ length: (x.n - r[i].n) / every - 1 }, (_, k) => { const d = new Date((r[i].n + (k + 1) * every) * DAY); return fromWall({ ...x.w, y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate() }, tz); }))).filter(missed).sort((a, b) => a - b);
    if (out.length && (!except || out.length > 4)) return '';
    const days = [...rows.entries()].sort(([a], [b]) => ((+a[0] + 6) % 7) - ((+b[0] + 6) % 7) || (a < b ? -1 : 1)).map(([k]) => [WEEK[+k[0]], k.slice(2)]), same = days.every((d) => d[1] === days[0][1]);
    const on = same ? `${list(days.map((d) => d[0]))} at ${days[0][1]}` : list(days.map((d) => d.join(' at ')));
    return `on ${on}${every === 14 ? ', every two weeks' : ''}, from ${date(first)}${until - last > 32 * DAY ? ` to ${date(last)}` : ''}${out.length ? `, but not on ${list(out.map(date))}` : ''}`;
  }
}
const closed = (s: string) => (/, (from|every|and the ones)/.test(s) ? s + ',' : s); // before a verb

/** The message, in words a B1 learner knows. `again`: they have had one a moment ago, and it isn't right any more. */
export function newsText({ gone, came, other, was, now, until }: ClassNews, again = false): string {
  const tz = (came[0] ?? other[0] ?? gone[0]).tz, on = new Set(now.map(minute)), isOn = (t: number) => on.has(Math.floor(t / 60000));
  const many = (l: ClassTime[]) => l.length > 1;
  const places = (l: ClassTime[]) => { const w = new Set(l.map(where)), it = many(l); return w.size > 1 ? '' : l[0].online ? ` ${it ? 'They are' : 'It is'} online.` : l[0].place ? ` The place is ${l[0].place}.` : gone.some((t) => t.online) ? ` ${it ? 'They are' : 'It is'} in person.` : ''; };
  const out: string[] = [];
  const old = gone.length ? when(gone, tz, until, isOn, false) : '', next = came.length ? when(came, tz, until, (t) => !isOn(t), true) : '';
  if (old && next && gone.length === came.length) out.push(many(gone) ? `Our classes ${closed(old)} have moved. They are now ${next}.${places(came)}` : `Our class ${old} has moved. It is now ${next}.${places(came)}`);
  else {
    if (old) out.push(many(gone) ? `There are no classes ${old}.` : `There is no class ${old}.`);
    if (next) out.push((many(came) ? `There are classes ${next}.` : `There is a class ${next}.`) + places(came));
  }
  // The same time in another place, once for each new place.
  for (const w of new Set(other.map((t) => `${t.online}${where(t)}`))) {
    const these = other.filter((t) => `${t.online}${where(t)}` === w), t = these[0], turned = was[other.indexOf(t)].online !== t.online, which = when(these, tz, until, () => false, false);
    out.push(`${many(these) ? `Our classes ${closed(which)} are` : `Our class ${which} is`} ${t.online ? 'now online.' : turned || !t.place ? `now in person.${t.place ? ` The place is ${t.place}.` : ''}` : `in a new place: ${t.place}.`}`);
  }
  // Learners who join from anywhere, or a teacher who is somewhere else: whose clock it is.
  if ([...came, ...other, ...gone].some((t) => t.online) || !sameClock(tz, localZone())) out.push(`These are ${cityOf(tz)} times. Home in ELT Suite shows your next class in your own time.`);
  return [`Hello everyone. ${again ? 'There is another change to our classes. Please don’t use the times in my last message.' : 'There is a change to our classes.'}`, ...out].join('\n');
}

// What each class's learners know, until the changes are old. A page opened again a moment later carries on.
type Known = { times: ClassTime[]; until: number; at: number; told: boolean };
const known = new Map<string, Known>(), QUICK = 10 * 60000;
/** Before a change: these are the times the learners know. Changes one after another are told together. */
export function beforeChange(classId: string, times: ClassTime[], now = Date.now()) {
  const k = known.get(classId);
  if (k && now - k.at < QUICK) k.at = now; else known.set(classId, { times, until: now + AHEAD, at: now, told: false });
}
/** They were told: what is in the calendar now is what they know. */
export const told = (classId: string, times: ClassTime[], now = Date.now()) => void known.set(classId, { times, until: now + AHEAD, at: now, told: true });
/** What they haven't been told, and whether they have had a message that is wrong now. */
export function untold(classId: string | null | undefined, times: () => ClassTime[]): { news: ClassNews; again: boolean } | null {
  const k = classId ? known.get(classId) : undefined, news = k ? classNews(k.times, times(), k.until) : null;
  return news && { news, again: k!.told };
}
