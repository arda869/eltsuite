import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import type { Item } from './classes';
import { localDay } from './days';
import { hasVideoRoom, modeOfItem } from './lessonMode';
import type { Learner } from './learners';
import { minutesOf, type Attendance } from './reports';
import { lessonOf, loneLessons, occurrences, type Occurrence, type Session } from './sessions';

// “Who was there?”: attendance a teacher writes down for a lesson that wasn't taught live. Who was there goes into the
// class's one attendance (classes/{c}/attendance), as a live lesson's does, with the length of the lesson as the minutes.
// classes/{c}/registers/{id} says only that it was written down, for which time in the calendar, and what the class did.
// Learners can't read a register (firestore.rules). With nobody saved there is no register: a tick on the screen is nothing yet.

export type Register = { id: string; /** The lesson; '' when none was chosen for that time. */ itemId: string; /** What its attendance is kept under. */ key: string; title: string; day: string; start: number; end: number; did: string; at: number };
/** What a class did, in one line. The rules hold the same length. */
export const DID_MAX = 300;

export function useRegisters(classId: string, on = true) {
  const [list, setList] = useState<Register[] | null>(null);
  useEffect(() => {
    setList(null);
    if (!classId || !on) return;
    return onSnapshot(collection(db, 'classes', classId, 'registers'), (s) => setList(s.docs.map((d) => ({ ...(d.data() as Omit<Register, 'id'>), id: d.id }))), () => setList([]));
  }, [classId, on]);
  return list;
}

/** One time in the calendar. The times of a series keep their numbers, so a time that moves keeps its register. */
const registerId = (o: Occurrence) => `${o.s.id}_${o.week}`;
type Time = { s: Session; start: number; end: number; week: number; off?: unknown };
/** It is over, it was face to face and it wasn't cancelled. Whether it was taught live is for `recordOf` to say. */
export const canRecord = (o: Time, item: Pick<Item, 'type' | 'mode'> | undefined, now = Date.now()) =>
  o.s.kind === 'class' && !!o.s.classId && !o.off && o.end <= now && !(o.s.online && (!item || hasVideoRoom(modeOfItem(item))));

export type Kept = { id: string; key: string; reg?: Register; rows: Attendance[]; /** The lesson was taught live, which keeps its own record. */ live: boolean };
/** What is written down for a time already. A lesson given twice has its second time under a key of its own. */
export function recordOf(o: Occurrence, item: Pick<Item, 'id'> | undefined, registers: Register[], attendance: Attendance[]): Kept {
  const id = registerId(o), reg = registers.find((r) => r.id === id) ?? (item ? registers.find((r) => r.itemId === item.id && r.start === o.start) : undefined);
  const key = reg?.key ?? (item && !registers.some((r) => r.key === item.id) ? item.id : id);
  return { id: reg?.id ?? id, key, reg, rows: attendance.filter((a) => a.itemId === key), live: !reg && !!item && attendance.some((a) => a.itemId === item.id && a.minutes > 0) };
}

type Roster = Learner & { createdAt?: { toMillis?: () => number } | null };
export type Came = { id: string; uid: string; name: string; row?: Attendance };
/** Who can have been there: the class's learners who had joined by that day (the teacher's own), and anyone written down who has left since. */
export function whoCould(learners: Learner[], start: number, rows: Attendance[]): Came[] {
  const day = localDay(start), rowOf = (uid: string) => rows.find((a) => a.uid === uid);
  const here = (learners as Roster[]).filter((l) => l.authUid && (rowOf(l.authUid) || l.createdAt === undefined || localDay(l.createdAt?.toMillis?.() ?? Date.now()) <= day));
  const left = rows.filter((a) => !learners.some((l) => l.authUid === a.uid));
  return [...here.map((l) => ({ id: l.id, uid: l.authUid, name: l.displayName, row: rowOf(l.authUid) })), ...left.map((a) => ({ id: a.learnerId, uid: a.uid, name: a.name || 'A learner who has left', row: a }))]
    .sort((a, b) => a.name.localeCompare(b.name));
}

type Write = { path: 'attendance' | 'registers'; id: string; from: object | null; to: object | null };
/** In one write: all of it, or none. `undo` puts everything back as it was. */
function put(classId: string, writes: Write[]) {
  const go = (back: boolean) => {
    const batch = writeBatch(db);
    for (const w of writes) { const ref = doc(db, 'classes', classId, w.path, w.id), to = back ? w.from : w.to; if (to) batch.set(ref, to); else batch.delete(ref); }
    return batch.commit();
  };
  return { done: go(false), undo: () => go(true) };
}
const bare = <T extends { id: string }>({ id: _id, ...rest }: T) => rest; // eslint-disable-line @typescript-eslint/no-unused-vars
/** Written down by hand, or counted by a lesson taught live: those minutes are never thrown away. */
const away = (a: Attendance) => (a.minutes ? { ...bare(a), corrected: 0, note: 'corrected by the teacher' } : null);

export function saveRegister(classId: string, o: Occurrence, item: Pick<Item, 'id'> | undefined, kept: Kept, people: Came[], here: Set<string>, did: string) {
  const length = Math.max(1, Math.round((o.end - o.start) / 60000)), day = localDay(o.start);
  const writes = people.flatMap((p): Write[] => {
    const id = `${kept.key}_${p.uid}`, there = !!p.row && minutesOf(p.row) > 0;
    if (here.has(p.uid) === there && (there || !p.row)) return [];
    const from = p.row ? bare(p.row) : null;
    return [{ path: 'attendance', id, from, to: !here.has(p.uid) ? away(p.row!) : p.row?.minutes ? { ...bare(p.row), corrected: null, note: '' }
      : { itemId: kept.key, learnerId: p.id, uid: p.uid, name: p.name, day, firstAt: o.start, lastAt: o.end, minutes: 0, corrected: length, note: 'added by the teacher' } }];
  });
  const now: Omit<Register, 'id'> = { itemId: kept.reg?.itemId ?? item?.id ?? '', key: kept.key, title: item ? '' : o.s.title.slice(0, 200), day, start: o.start, end: o.end, did: did.trim().slice(0, DID_MAX), at: Date.now() };
  return put(classId, [...writes, { path: 'registers', id: kept.id, from: kept.reg ? bare(kept.reg) : null, to: now }]);
}
/** As if nobody had written it down. */
export const clearRegister = (classId: string, kept: Kept) => put(classId, [
  ...kept.rows.map((a): Write => ({ path: 'attendance', id: a.id, from: bare(a), to: a.minutes ? { ...bare(a), corrected: null, note: '' } : null })),
  ...(kept.reg ? [{ path: 'registers', id: kept.id, from: bare(kept.reg), to: null } as Write] : []),
]);

/** The time in the calendar a register is for, as it was then: it may have gone since. */
export const timeOfRegister = (classId: string, r: Register): Occurrence => { const [, id, week] = /^(.*)_(\d+)$/.exec(r.id) ?? ['', r.id, '0']; return { s: { id, owner: '', ownerName: '', kind: 'class', title: r.title, classId, itemId: r.itemId || null, start: r.start, mins: Math.round((r.end - r.start) / 60000), online: false }, start: r.start, end: r.end, week: Number(week) }; };

export type Past = { o: Occurrence; item?: Item; kept: Kept };
/** The finished times of a class since `from` that can be written down, the latest first: those in the calendar, and lessons
 *  with a date of their own, an hour each as the calendar shows them. */
export function pastTimes(classId: string, sessions: Session[], items: Item[], registers: Register[], attendance: Attendance[], from: number, now = Date.now()): Past[] {
  const alone = loneLessons(sessions, items, classId, from, now).map((i): Occurrence => { const start = i.schedule!.at, online = hasVideoRoom(modeOfItem(i)); return { s: { id: 'i:' + i.id, owner: '', ownerName: '', kind: 'class', title: i.title, classId, itemId: i.id, start, mins: 60, online }, start, end: start + 3600e3, week: 0 }; });
  return [...occurrences(sessions, from, now), ...alone].map((o) => { const item = lessonOf(o, items); return { o, item, kept: recordOf(o, item, registers, attendance) }; })
    .filter(({ o, item, kept }) => canRecord(o, item, now) && !kept.live).sort((a, b) => b.o.start - a.o.start);
}
