import { said } from './said';
import { cityOf, fromWall, localZone, sameClock, wallOf } from './tz';

// “Tell the class”: what changed in a class's times, and a message to its learners about it. Nothing is saved. The times
// before the first change are set against the times now, so several quick changes make one message, always with the latest
// times, and a change that was undone isn't in it.

export type ClassTime = { start: number; end: number; online: boolean; place: string; tz: string; /** It is cancelled: what the days off are called, or nothing. */ off?: string };
export type ClassNews = { gone: ClassTime[]; came: ClassTime[]; other: ClassTime[]; /** Cancelled before the learners knew of them, and new times come around them: a holiday in a new week plan. */ never?: ClassTime[]; /** What was at those times before. */ was: ClassTime[]; now: ClassTime[]; until: number };
const DAY = 864e5, minute = (t: ClassTime) => Math.floor(t.start / 60000);
const where = (t: ClassTime) => (t.online ? 'online' : t.place);
/** How far ahead we look: a series without an end goes on past it. */
export const AHEAD = 364 * DAY;

/** What the learners don't know yet, or nothing. Only what is still to come counts. */
export function classNews(before: ClassTime[], now: ClassTime[], until: number, at = Date.now()): ClassNews | null {
  const offs = (l: ClassTime[]) => new Map(l.filter((t) => t.off !== undefined).map((t) => [minute(t), t.off])), offNow = offs(now), offThen = offs(before);
  const ahead = (l: ClassTime[]) => l.filter((t) => t.off === undefined && t.start > at && t.start < until).sort((a, b) => a.start - b.start);
  const was = ahead(before), is = ahead(now), old = new Map(was.map((t) => [minute(t), t])), fresh = new Map(is.map((t) => [minute(t), t]));
  // What is gone is cancelled, or not there at all; what came may have been cancelled before.
  const gone = was.filter((t) => !fresh.has(minute(t))).map((t) => ({ ...t, off: offNow.get(minute(t)) })), came = is.filter((t) => !old.has(minute(t))).map((t) => ({ ...t, off: offThen.get(minute(t)) }));
  const other = is.filter((t) => { const o = old.get(minute(t)); return o && (o.online !== t.online || where(o) !== where(t) || o.end !== t.end); });
  const knew = new Set(before.map(minute)), never = came.length ? now.filter((t) => t.off !== undefined && t.start > at && t.start < until && !knew.has(minute(t))).sort((a, b) => a.start - b.start) : [];
  return gone.length || came.length || other.length ? { gone, came, other, ...(never.length ? { never } : {}), was: other.map((t) => old.get(minute(t))!), now: is, until } : null;
}

const list = (w: string[]) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const words = (tz: string) => {
  const clock = (t: number) => said(t, { timeZone: tz, hour: '2-digit', minute: '2-digit' });
  const date = (t: number) => said(t, { timeZone: tz, day: 'numeric', month: 'long', ...(t - Date.now() > 250 * DAY ? { year: 'numeric' } : {}) });
  const day = (t: number, short = false) => `${said(t, { timeZone: tz, weekday: short ? 'short' : 'long' })} ${date(t)}`;
  return { clock, date, day };
};
/** Most dates that are said one by one. */
const MOST = 12;
/** Times with one rule: the same days and clock every week, or every two. `gaps`: the weeks that aren't in the list. */
type Weekly = { days: number[]; clocks: string[]; every: number; gaps: number[] };
function weekly(all: ClassTime[], tz: string): Weekly | null {
  if (all.length < 3) return null;
  const rows = new Map<string, { n: number; t: number; w: ReturnType<typeof wallOf> }[]>(), { clock } = words(tz);
  for (const { start: t } of all) { const w = wallOf(t, tz), n = Date.UTC(w.y, w.mo - 1, w.d) / DAY, key = `${(n + 3) % 7} ${clock(t)}`; rows.set(key, [...(rows.get(key) ?? []), { n, t, w }]); }
  const between = [...rows.values()].flatMap((r) => r.slice(1).map((x, i) => x.n - r[i].n)), every = Math.min(...between), first = all[0].start, last = all[all.length - 1].start;
  if ((every !== 7 && every !== 14) || between.some((g) => g % every)) return null;
  if ([...rows.values()].some((r) => r[0].t - first >= every * DAY || last - r[r.length - 1].t >= every * DAY)) return null;
  const gaps = [...rows.values()].flatMap((r) => r.slice(1).flatMap((x, i) => Array.from({ length: (x.n - r[i].n) / every - 1 }, (_, k) => { const d = new Date((r[i].n + (k + 1) * every) * DAY); return fromWall({ ...x.w, y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate() }, tz); }))).sort((a, b) => a - b);
  const keys = [...rows.keys()].sort();
  return { days: keys.map((k) => (+k[0] + 1) % 7), clocks: keys.map((k) => k.slice(2)), every, gaps };
}
const sameClocks = (w: Weekly) => w.clocks.every((c) => c === w.clocks[0]);
/** “Wednesdays at 18:00”, “Mondays at 10:00 and Wednesdays at 18:00”. */
const onDays = (w: Weekly) => (sameClocks(w) ? `${list(w.days.map((d) => WEEK[d] + 's'))} at ${w.clocks[0]}` : list(w.days.map((d, i) => `${WEEK[d]}s at ${w.clocks[i]}`)));
/** “Wed 17 March and Wed 24 March at 18:00”. clocks: false leaves the time out. */
function dates(l: ClassTime[], tz: string, clocks = true) {
  const { clock, day } = words(tz), some = l.slice(0, MOST).map((t) => t.start), one = some.every((t) => clock(t) === clock(some[0])), short = l.length > 1, more = l.length > MOST ? ', and the ones after that' : '';
  return (!clocks || one ? list(some.map((t) => day(t, short))) + (clocks ? ` at ${clock(some[0])}` : '') : list(some.map((t) => `${day(t, short)} at ${clock(t)}`))) + more;
}

/** The message, in few words that a B1 learner knows. `again`: they have had one that isn't right any more. `to`: the name, in a class of one. */
export function newsText({ gone, came, other, never = [], was, now, until }: ClassNews, again = false, to = 'everyone'): string {
  const tz = (came[0] ?? other[0] ?? gone[0]).tz, { clock, date, day } = words(tz), out: string[] = [];
  const on = new Map(now.map((t) => [minute(t), t])), changed = new Set([...came, ...other].map(minute)), many = (l: ClassTime[]) => l.length > 1;
  const sameDay = (a: ClassTime, b: ClassTime) => day(a.start) === day(b.start);
  const length = (t: ClassTime) => t.end - t.start, one = (l: ClassTime[], f: (t: ClassTime) => unknown) => l.every((t) => f(t) === f(l[0]));
  /** A rule is for these times only if no other class of this week day and hour stays as it was between them. Then whether it has to say where it ends. */
  const stays = (w: Weekly, l: ClassTime[]) => {
    const rest = now.filter((t) => !changed.has(minute(t)) && w.days.some((d, i) => day(t.start).startsWith(WEEK[d]) && clock(t.start) === w.clocks[i]));
    return { between: rest.some((t) => t.start > l[0].start && t.start < l[l.length - 1].start), after: rest.some((t) => t.start > l[l.length - 1].start) };
  };
  const from = (l: ClassTime[], last: boolean) => `From ${day(l[0].start)}${last ? ` to ${day(l[l.length - 1].start)}` : ''}`;
  const where2 = (t: ClassTime, turned: boolean) => (t.online ? 'online' : turned || !t.place ? `in person${t.place ? `. The place is ${t.place}` : ''}` : `in a new place: ${t.place}`);
  /** Where they are now: only when that or the day changed. */
  const place = (l: ClassTime[], old: ClassTime[] = []) => {
    if (!one(l, where) || (old.length && l.every((t, i) => sameDay(t, old[i]) && where(t) === where(old[i]) && t.online === old[i].online))) return '';
    return l[0].online ? ` ${many(l) ? 'They are' : 'It is'} online.` : l[0].place ? ` The place is ${l[0].place}.` : old.some((t) => t.online) ? ` ${many(l) ? 'They are' : 'It is'} in person.` : '';
  };
  const ends = (l: ClassTime[], old: ClassTime[]) => (l.every((t, i) => length(t) === length(old[i])) || !one(l, (t) => clock(t.end)) ? '' : ` ${many(l) ? 'They finish' : 'It finishes'} at ${clock(l[0].end)}.`);

  // The ones with a name (a holiday) come first.
  const alike = (l: ClassTime[]) => [...new Set(l.map((t) => t.off))].sort((a, b) => +!!b - +!!a).map((off) => ({ off, l: l.filter((t) => t.off === off) }));
  for (const { off, l } of alike(never)) out.push(`There ${many(l) ? 'are no classes' : 'is no class'} on ${dates(l, tz, false)}${off && ` (${off})`}.`);
  const told1 = new Set(never.map(minute));
  if (!gone.some((t) => t.off) && gone.length && gone.length === came.length && came.every((t) => t.off === undefined)) {
    const a = weekly(gone, tz), b = weekly(came, tz), same = gone.every((t, i) => sameDay(t, came[i])), oneClock = one(gone, (t) => clock(t.start)) && one(came, (t) => clock(t.start));
    const s = a && stays(a, gone), rest = place(came, gone) + ends(came, gone);
    if (same && oneClock && a && s && !s.between) out.push(`${from(came, s.after)}, our ${list(a.days.map((d) => WEEK[d]))} classes start at ${clock(came[0].start)}, not ${clock(gone[0].start)}.${rest}`);
    else if (same && oneClock) out.push(`${many(came) ? 'Our classes' : 'Our class'} on ${dates(came, tz, false)} ${many(came) ? 'are' : 'is'} now at ${clock(came[0].start)}, not ${clock(gone[0].start)}.${rest}`);
    else if (a && b && s && !s.between && a.every === b.every && !b.gaps.some((t) => !on.has(Math.floor(t / 60000)) && !told1.has(Math.floor(t / 60000)))) {
      const start = gone[0].start < came[0].start ? gone : came;
      out.push(`${from(start, s.after)}, our classes are on ${onDays(b)}, not ${onDays(a)}.${start === came ? '' : ` The first one is on ${day(came[0].start)}.`}${rest}`);
    } else out.push(many(came) ? `Our classes on ${dates(gone, tz)} have moved. They are now on ${dates(came, tz)}.${rest}` : `Our class on ${dates(gone, tz, now.some((t) => sameDay(t, gone[0])))} has moved. It is now on ${dates(came, tz)}.${rest}`);
  } else {
    for (const { off, l: gone1 } of alike(gone)) {
      const gone = gone1, a = weekly(gone, tz), s = a && stays(a, gone), twice = now.some((t) => sameDay(t, gone[0]));
      // The hour only when the class meets at another hour of that day too.
      const hour = a && now.some((t) => t.start > gone[0].start && a.days.some((d) => day(t.start).startsWith(WEEK[d])));
      if (off !== undefined) out.push(`${a && s && !s.between ? `${from(gone, s.after)}, our ${hour ? `classes on ${onDays(a)}` : `${list([...new Set(a.days)].map((d) => WEEK[d]))} classes`}` : `${many(gone) ? 'Our classes' : 'Our class'} on ${dates(gone, tz, twice)}`} ${many(gone) ? 'are' : 'is'} cancelled${off && ` (${off})`}.`);
      else if (a && s && !s.between) out.push(`${from(gone, s.after)}, there are no ${hour ? `classes on ${onDays(a)}` : `${list([...new Set(a.days)].map((d) => WEEK[d]))} classes`}.`);
      else out.push(many(gone) ? `There are no classes on ${dates(gone, tz)}.` : `There is no class on ${dates(gone, tz)}.`);
    }
    for (const { off, l: came1 } of alike(came)) {
      const came = came1;
      if (off !== undefined) { out.push(`${many(came) ? 'Our classes' : 'Our class'} on ${dates(came, tz, false)} ${many(came) ? 'are' : 'is'} on again${one(came, (t) => clock(t.start)) ? `, at ${clock(came[0].start)}` : ''}.`); continue; }
      const b = weekly(came, tz), not = (b?.gaps ?? []).filter((t) => !on.has(Math.floor(t / 60000)) && !told1.has(Math.floor(t / 60000))), last = came[came.length - 1].start;
      if (b && not.length < 5) out.push(`${from(came, false)}, there are classes on ${onDays(b)}${b.every === 14 ? ', every two weeks' : ''}${not.length ? `, but not on ${list(not.map(date))}` : ''}.${until - last > 32 * DAY ? ` The last one is on ${day(last)}.` : ''}${place(came)}`);
      else out.push((many(came) ? `There are classes on ${dates(came, tz)}.` : `There is a class on ${dates(came, tz)}.`) + place(came));
    }
  }
  // The same time: another place, or another end. Once for each.
  const how = (t: ClassTime) => { const o = was[other.indexOf(t)]; return { turned: o.online !== t.online, moved: o.online !== t.online || where(o) !== where(t), end: o.end !== t.end }; };
  const is = (l: ClassTime[], verb: [string, string], rest: string) => {
    const w = weekly(l, tz), s = w && stays(w, l), two = now.some((t) => t.start !== l[0].start && sameDay(t, l[0]));
    if (w && s && !s.between && !w.gaps.some((t) => on.has(Math.floor(t / 60000)))) return `${from(l, s.after)}, our ${list([...new Set(w.days)].map((d) => WEEK[d]))} classes ${verb[1]} ${rest}.`;
    return many(l) ? `Our classes on ${dates(l, tz, false)} ${verb[1]} ${rest}.` : `Our class on ${dates(l, tz, two)} ${verb[0]} ${rest}.`;
  };
  for (const w of new Set(other.filter((t) => how(t).moved).map((t) => `${t.online}${where(t)}`))) { const l = other.filter((t) => how(t).moved && `${t.online}${where(t)}` === w); out.push(is(l, ['is now', 'are now'], where2(l[0], how(l[0]).turned))); }
  const ending = (t: ClassTime) => `${clock(t.end)}, not ${clock(was[other.indexOf(t)].end)}`;
  for (const e of new Set(other.filter((t) => how(t).end).map(ending))) out.push(is(other.filter((t) => how(t).end && ending(t) === e), ['now finishes', 'now finish'], `at ${e}`));
  // Learners who join from anywhere, or a teacher who is somewhere else: whose clock it is.
  if ([...came, ...other, ...gone].some((t) => t.online) || !sameClock(tz, localZone())) out.push(/^(UTC|GMT|Etc\b|[A-Z]{3,4}$)/.test(tz) ? 'This is your teacher’s time.' : `This is ${cityOf(tz)} time.`);
  return [`Hello ${to}.${again ? ' Please don’t use the times in my last message.' : ''}`, ...out].join('\n');
}

// What each class's learners know, until they are told: kept on this device for a day, apart for each person who signs in.
type Known = { times: ClassTime[]; until: number; at: number; /** The times in the last message. */ said: number[] };
const KEEP = DAY, key = (uid: string, classId: string) => `ll.tell.${uid}.${classId}`;
const read = (uid: string, classId: string): Known | undefined => {
  try { const k = JSON.parse(localStorage.getItem(key(uid, classId)) ?? 'null') as Known | null; if (k && Date.now() - k.at < KEEP) return k; if (k) localStorage.removeItem(key(uid, classId)); } catch { /* private window */ }
};
const write = (uid: string, classId: string, k: Known) => { try { localStorage.setItem(key(uid, classId), JSON.stringify(k)); } catch { /* private window, or full: it isn't offered */ } };
/** Before a change: these are the times the learners know. Changes one after another are told together. */
export function beforeChange(uid: string, classId: string, times: ClassTime[], now = Date.now()) {
  const k = read(uid, classId);
  write(uid, classId, k ? { ...k, at: now } : { times, until: now + AHEAD, at: now, said: [] });
}
/** They were told: what is in the calendar now is what they know. */
export const told = (uid: string, classId: string, times: ClassTime[], { came, other, gone, never = [] }: ClassNews, now = Date.now()) => write(uid, classId, { times, until: now + AHEAD, at: now, said: [...came, ...other, ...gone, ...never].map(minute) });
/** What they haven't been told, and whether a time in the last message is wrong now. */
export function untold(uid: string, classId: string | null | undefined, times: () => ClassTime[]): { news: ClassNews; again: boolean } | null {
  const k = classId ? read(uid, classId) : undefined, news = k ? classNews(k.times, times(), k.until) : null;
  return news && { news, again: [...news.gone, ...news.came, ...news.other].some((t) => k!.said.includes(minute(t))) };
}
