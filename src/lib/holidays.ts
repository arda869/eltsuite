import { collection, doc, onSnapshot, type WriteBatch } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase';
import type { Off } from './series';
import { cancelEach, cancelTimes, changeOff, occurrences, putBack, startOf, zoneOf, type Session, type Times, type Undo } from './sessions';
import { wallOf } from './tz';

// Days without lessons: a teacher's own list (users/{uid}/holidays). Saving one cancels the class sessions in it, each
// marked with its name and id, so everyone who sees the session knows why it is off; removing it brings them back.

export type Holiday = { id: string; name: string; /** The first and the last day, YYYY-MM-DD. */ from: string; to: string; classes: 'all' | string[]; at: number };
export type New = Omit<Holiday, 'id' | 'at'>;
const DAY = 864e5;
export const dayOf = (t: number, tz?: string) => { const w = wallOf(t, tz ?? zoneOf({})); return `${w.y}-${String(w.mo).padStart(2, '0')}-${String(w.d).padStart(2, '0')}`; };
const of = (h: Pick<Holiday, 'classes'>, classId?: string | null) => !!classId && (h.classes === 'all' || h.classes.includes(classId));
const holds = (h: Pick<Holiday, 'from' | 'to' | 'classes'>, s: Session, start: number) => { const day = dayOf(start, zoneOf(s)); return s.kind === 'class' && of(h, s.classId) && day >= h.from && day <= h.to; };
/** What these days are called, for the head of a day. */
export const namesOn = (list: Holiday[], day: number) => holidaysOn(list, day).map((h) => h.name).join(', ');
export const holidaysOn = (list: Holiday[], day: number) => { const d = dayOf(day); return list.filter((h) => d >= h.from && d <= h.to); };

/** The class sessions still to come that these days cancel: never a meeting, nor what is cancelled already. */
export function coveredBy(h: Pick<Holiday, 'from' | 'to' | 'classes'>, sessions: Session[], now = Date.now()): Times[] {
  const a = Date.parse(h.from) - DAY, b = Date.parse(h.to) + 2 * DAY, out = new Map<string, Times>();
  for (const o of occurrences(sessions, Math.max(a, now), b)) {
    if (o.start <= now || !holds(h, o.s, o.start)) continue;
    const t = out.get(o.s.id);
    if (t) t.weeks.push(o.week); else out.set(o.s.id, { s: o.s, weeks: [o.week] });
  }
  return [...out.values()];
}
const col = (uid: string) => collection(db, 'users', uid, 'holidays');
const write = (uid: string, h: Holiday, there: boolean) => (batch: WriteBatch, back: boolean) => { const { id, ...rest } = h, ref = doc(col(uid), id); if (there !== back) batch.set(ref, rest); else batch.delete(ref); };
/** Saves the days and cancels what is in them, in one write. */
export async function addHoliday(uid: string, h: New, sessions: Session[]): Promise<{ undo: Undo; times: Times[] }> {
  const id = doc(col(uid)).id, times = coveredBy(h, sessions);
  return { times, undo: await cancelTimes(times, { name: h.name, holiday: id }, write(uid, { ...h, id, at: Date.now() }, true)) };
}
/** What each of these cancels, for several at once: a lesson on two of them counts for the first. */
export function coveredByEach<H extends Pick<Holiday, 'from' | 'to' | 'classes'>>(list: H[], sessions: Session[], now = Date.now()): { h: H; times: Times[] }[] {
  const had = new Set<string>();
  return list.map((h) => ({ h, times: coveredBy(h, sessions, now).map(({ s, weeks }) => ({ s, weeks: weeks.filter((w) => { const key = `${s.id}:${w}`; return !had.has(key) && had.add(key); }) })).filter((t) => t.weeks.length) }));
}
/** Saves several and cancels what is in them, in one write. */
export async function addHolidays(uid: string, list: New[], sessions: Session[]): Promise<{ undo: Undo; times: Times[] }> {
  const all = coveredByEach(list, sessions).map((x) => ({ ...x, h: { ...x.h, id: doc(col(uid)).id, at: Date.now() } }));
  const undo = await cancelEach(all.map(({ h, times }) => ({ why: { name: h.name, holiday: h.id }, times })), (batch, back) => all.forEach(({ h }) => write(uid, h, true)(batch, back)));
  return { undo, times: all.flatMap((x) => x.times) };
}
/** What these days cancelled, in the classes this teacher still has. */
export const cancelledBy = (h: Holiday, sessions: Session[]): Times[] => sessions.flatMap((s) => { const weeks = (s.off ?? []).filter((o) => o.holiday === h.id).flatMap((o) => o.weeks); return weeks.length ? [{ s, weeks }] : []; });
/** Takes the days out again: what they cancelled is on as before, unless other days off in the list cover it too. */
export async function removeHoliday(uid: string, h: Holiday, sessions: Session[], list: Holiday[]): Promise<{ undo: Undo; times: Times[] }> {
  const times = cancelledBy(h, sessions);
  return { times, undo: await putBack(times, byOthers(h, list), write(uid, h, false)) };
}
/** The other days off in the list that cover a time, for one that these don't cancel any more. */
const byOthers = (h: Holiday, list: Holiday[]) => (s: Session, start: number): Pick<Off, 'name' | 'holiday'> | undefined => { const x = list.find((o) => o.id !== h.id && holds(o, s, start)); return x && { name: x.name, holiday: x.id }; };
const some = (list: Times[]) => list.filter((t) => t.weeks.length);
/** What changes when these days become `next`: the lessons that come back, and those that are cancelled now. Only lessons
 *  still to come: `past` says that some before now are outside the new days and stay as they are. A lesson on the old days
 *  that is on (put back by hand, or added later) stays on. */
export function changesOf(h: Holiday, next: New, sessions: Session[], list: Holiday[], now = Date.now()): { back: Times[]; off: Times[]; past: boolean } {
  const other = byOthers(h, list), out = some(cancelledBy(h, sessions).map(({ s, weeks }) => ({ s, weeks: weeks.filter((w) => !holds(next, s, startOf(s, w)) && !other(s, startOf(s, w))) })));
  return {
    back: some(out.map(({ s, weeks }) => ({ s, weeks: weeks.filter((w) => startOf(s, w) > now) }))), past: out.some(({ s, weeks }) => weeks.some((w) => startOf(s, w) <= now)),
    off: some(coveredBy(next, sessions, now).map(({ s, weeks }) => ({ s, weeks: weeks.filter((w) => !holds(h, s, startOf(s, w))) }))),
  };
}
/** The days with another name, other dates or other classes, and their lessons, in one write. It fails as a whole when the days are gone. */
export async function changeHoliday(uid: string, h: Holiday, next: New, sessions: Session[], list: Holiday[]): Promise<{ undo: Undo; times: Times[]; back: Times[]; off: Times[] }> {
  const now = Date.now(), { back, off } = changesOf(h, next, sessions, list, now), other = byOthers(h, list);
  const steps = new Map(cancelledBy(h, sessions).map(({ s, weeks }) => [s.id, { s, back: weeks.filter((w) => !holds(next, s, startOf(s, w))), weeks: [] as number[] }]));
  for (const { s, weeks } of off) steps.set(s.id, { s, back: steps.get(s.id)?.back ?? [], weeks });
  const undo = await changeOff([...steps.values()], { name: next.name, holiday: h.id }, (s, start) => other(s, start) ?? (start <= now ? { name: h.name } : undefined),
    (batch, undone) => { const { id: _id, ...was } = h; batch.update(doc(col(uid), h.id), undone ? was : { ...was, ...next }); });
  return { undo, back, off, times: [...back, ...off] };
}
export const countOf = (list: Times[]) => list.reduce((n, t) => n + t.weeks.length, 0);
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], number = (n: number) => NUMBERS[n] ?? String(n);
/** One line before it is saved: “Two lessons come back. One more is cancelled.” */
export function changeText({ back, off, past }: ReturnType<typeof changesOf>): string {
  const b = countOf(back), o = countOf(off);
  return [b && `${number(b)} ${b === 1 ? 'lesson comes' : 'lessons come'} back.`, o && (b ? `${number(o)} more ${o === 1 ? 'is' : 'are'} cancelled.` : `${number(o)} more ${o === 1 ? 'lesson is' : 'lessons are'} cancelled.`), !b && !o && 'No lessons change.', past && 'Lessons before now stay as they are.'].filter(Boolean).join(' ');
}

export function useHolidays(uid?: string): Holiday[] {
  const [list, setList] = useState<Holiday[]>([]);
  useEffect(() => {
    setList([]);
    if (!uid) return;
    return onSnapshot(col(uid), (s) => setList(s.docs.map((d) => ({ ...(d.data() as Omit<Holiday, 'id'>), id: d.id })).sort((a, b) => (a.from < b.from ? -1 : 1))), () => setList([]));
  }, [uid]);
  return list;
}

const words = (key: string, year = false) => new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
/** “5 to 9 April”, “29 March to 9 April”, “5 April”. */
export const daysText = ({ from, to }: Pick<Holiday, 'from' | 'to'>) => (from === to ? words(from) : `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : words(from, from.slice(0, 4) !== to.slice(0, 4))} to ${words(to, from.slice(0, 4) !== to.slice(0, 4))}`);
/** One line for the form, when a new session falls on days without lessons. It is added all the same. */
export function inHolidays(list: Holiday[], classId: string | null | undefined, at: Pick<Session, 'start' | 'mins' | 'repeat' | 'tz'>, now = Date.now(), then?: string): string | undefined {
  const s = { ...at, id: '', kind: 'class', classId } as Session, h = classId ? list.find((x) => coveredBy(x, [s], Math.min(now, at.start - 1)).length) : undefined;
  return h && `“${h.name}” is ${h.from === h.to ? 'on' : 'from'} ${daysText(h)}. ${then ?? `Your class is still added on ${h.from === h.to ? 'that day' : 'those days'}.`}`;
}
/** A new series of a class, with what the days off in the list cancel. */
export const withHolidays = (s: Session, list: Holiday[], now = Date.now()): Session => list.reduce((x, h) => {
  const weeks = coveredBy(h, [x], now).flatMap((t) => t.weeks);
  return weeks.length ? { ...x, skip: [...(x.skip ?? []), ...weeks].sort((a, b) => a - b), off: [...(x.off ?? []).filter((o) => o.holiday !== h.id), { name: h.name, holiday: h.id, weeks: [...(x.off?.find((o) => o.holiday === h.id)?.weeks ?? []), ...weeks].sort((a, b) => a - b) }] } : x;
}, s);
