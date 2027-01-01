import { collection, doc, onSnapshot, type WriteBatch } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase';
import type { Off } from './series';
import { cancelTimes, occurrences, putBack, zoneOf, type Session, type Times, type Undo } from './sessions';
import { wallOf } from './tz';

// Days without lessons: a teacher's own list (users/{uid}/holidays). Saving one cancels the class sessions in it, each
// marked with its name and id, so everyone who sees the session knows why it is off; removing it brings them back.

export type Holiday = { id: string; name: string; /** The first and the last day, YYYY-MM-DD. */ from: string; to: string; classes: 'all' | string[]; at: number };
const DAY = 864e5;
export const dayOf = (t: number, tz?: string) => { const w = wallOf(t, tz ?? zoneOf({})); return `${w.y}-${String(w.mo).padStart(2, '0')}-${String(w.d).padStart(2, '0')}`; };
const of = (h: Pick<Holiday, 'classes'>, classId?: string | null) => !!classId && (h.classes === 'all' || h.classes.includes(classId));
const holds = (h: Pick<Holiday, 'from' | 'to' | 'classes'>, s: Session, start: number) => { const day = dayOf(start, zoneOf(s)); return s.kind === 'class' && of(h, s.classId) && day >= h.from && day <= h.to; };
/** What these days are called, for the head of a day. */
export const namesOn = (list: Holiday[], day: number) => { const d = dayOf(day); return list.filter((h) => d >= h.from && d <= h.to).map((h) => h.name).join(', '); };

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
export async function addHoliday(uid: string, h: Omit<Holiday, 'id' | 'at'>, sessions: Session[]): Promise<{ undo: Undo; times: Times[] }> {
  const id = doc(col(uid)).id, times = coveredBy(h, sessions);
  return { times, undo: await cancelTimes(times, { name: h.name, holiday: id }, write(uid, { ...h, id, at: Date.now() }, true)) };
}
/** What these days cancelled, in the classes this teacher still has. */
export const cancelledBy = (h: Holiday, sessions: Session[]): Times[] => sessions.flatMap((s) => { const weeks = (s.off ?? []).filter((o) => o.holiday === h.id).flatMap((o) => o.weeks); return weeks.length ? [{ s, weeks }] : []; });
/** Takes the days out again: what they cancelled is on as before, unless other days off in the list cover it too. */
export async function removeHoliday(uid: string, h: Holiday, sessions: Session[], list: Holiday[]): Promise<{ undo: Undo; times: Times[] }> {
  const times = cancelledBy(h, sessions), others = list.filter((x) => x.id !== h.id);
  const still = (s: Session, start: number): Pick<Off, 'name' | 'holiday'> | undefined => { const x = others.find((o) => holds(o, s, start)); return x && { name: x.name, holiday: x.id }; };
  return { times, undo: await putBack(times, still, write(uid, h, false)) };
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
export function inHolidays(list: Holiday[], classId: string | null | undefined, at: Pick<Session, 'start' | 'mins' | 'repeat' | 'tz'>, now = Date.now()): string | undefined {
  const s = { ...at, id: '', kind: 'class', classId } as Session, h = classId ? list.find((x) => coveredBy(x, [s], Math.min(now, at.start - 1)).length) : undefined;
  return h && `“${h.name}” is ${h.from === h.to ? 'on' : 'from'} ${daysText(h)}. Your class is still added on ${h.from === h.to ? 'that day' : 'those days'}.`;
}
