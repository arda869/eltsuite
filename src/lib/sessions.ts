import { said } from './said';
import { allKnown, keepKnown, lastKnown } from './lastKnown';
import { collection, deleteField, doc, getDoc, getDocs, limit, onSnapshot, query, setDoc, updateDoc, where, writeBatch, type DocumentReference, type Unsubscribe, type WriteBatch } from 'firebase/firestore';
import { isSupportTab } from './proxy';
import type { JSONContent } from '@tiptap/react';
import { useEffect, useMemo, useState } from 'react';
import { dayAndTime, time } from './days';
import { untouchedStart } from './blankTask';
import { auth, db } from './firebase';
import { cutSeries, dragDay, firstTime, keepSkips, renumbered, type Off, type Went } from './series';
import { localZone, validZone } from './tz';
import { eachTime, isSeries, repeatOf, type Repeat } from './repeat';
import type { Item, Topic } from './classes';

// Timetable: the classes, meetings and one-to-ones a teacher has, with their times. A class
// session uses the class's own video room, so its link is there from the start; a meeting gets
// a room the moment someone starts it. Weekly sessions are kept once, with how many weeks.

export type SessionKind = 'class' | 'meeting';
export type Session = {
  id: string;
  owner: string;
  ownerName: string;
  kind: SessionKind;
  title: string;
  classId?: string | null;
  itemId?: string | null; // the lesson to teach
  start: number; // the first time, ms
  mins: number;
  tz?: string; // the time zone a weekly session keeps its time in (IANA name)
  weeks?: number; // before repeat: weekly, this many times in all (1 = once)
  repeat?: Repeat | null; // how it repeats (lib/repeat.ts); none: once
  // A meeting's guests from outside: emailed a link and a calendar invitation, and again when it changes
  // (functions/notifications/session-invitations-logic.js). Who is invited to a class is never here, because the class's
  // learners can read this: it is in sessionInvites (src/lib/visitors.ts).
  guests?: Guest[];
  gone?: Guest[];
  hasGuests?: boolean;
  cancelled?: number; // taken out, with guests still to be told; the server then deletes it
  online: boolean;
  video?: { kind: 'eltsuite' | 'meet' | 'teams' | 'zoom' | 'link'; url?: string; by?: string } | null; // online in another tool (lib/meetings.ts)
  place?: string; // in person: where
  attendees?: string[]; // meeting: colleagues' uids
  names?: Record<string, string>;
  notes?: string; // in plain words
  notesDoc?: JSONContent | null; // the same with its formatting (src/editor/NotesEditor.tsx); none on older sessions
  showNotes?: boolean; // people from outside see the notes: in their email and before they join
  from?: string; // one time moved out of this series: whoever was invited to the series is invited to it
  skip?: number[]; // times (0-based) taken out of a series, and those that are cancelled: nothing happens then
  off?: Off[]; // which of them are cancelled: still shown, as “Cancelled”, and can be put back. One time alone that is cancelled skips 0
  makesUp?: number; // it makes up for the cancelled lesson that was at this time
  live?: { url: string; room: string; at: number; by: string; byName: string } | null;
  gcal?: Record<string, { id: string; h: string; at?: number } | null>; // each teacher's Google Calendar event (see lib/gcal.ts)
  guest?: string; // a meeting's link for people without ELT Suite: callLinks/<code>, pointed at the room when it starts
  at?: number;
};
export type Guest = { email: string; name?: string; h?: string; sent?: number };
export type Occurrence = { s: Session; start: number; end: number; week: number; off?: Off }; // week: the time's number in its series; off: it is cancelled
export { isSeries };

const col = collection(db, 'sessions');

const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
type New = Omit<Session, 'id'>;
type Doc = Record<string, unknown>;
/** Puts everything a change wrote back as it was: the sessions, and the dates of their lessons. `dated`: the planned
 *  lessons whose date changed, or went (datedText). */
export type Undo = (() => Promise<void>) & { dated?: { title: string; at: number | null }[] };

// A lesson and its time go together: when a time moves, the lesson dated to it moves too, and when it goes, the date goes.
// Every time of a series has its own lesson (lessonOf, below). A date the teacher set to another moment is left alone, and
// so is everything else about the lesson.
const HOUR = 3600e3, DAY = 864e5;
const minute = (t: number) => Math.floor(t / 60000);
/** Where the times of a class went: from each minute that moved to its new time, or null when it is gone. */
type Moves = { classId: string; to: Map<number, number | null> };
const timesOf = (s: New) => {
  const out = new Map<number, number>();
  eachTime(s, zoneOf(s), (i, t) => void (s.skip?.includes(i) || out.set(i, t)));
  return out;
};
const ruleOf = (s: New) => { const r = repeatOf(s); return r ? [r.freq, r.every, r.days?.length ?? 1, !!r.weekdays, r.by].join() : ''; };
/** What a change to a session does to its times. In a series, the times that are over stay as they were taught. */
export function movedTimes(from: New, into: New | New[] | null, now = Date.now()): Map<number, number | null> {
  const out = new Map<number, number | null>();
  if (from.kind !== 'class' || !from.classId) return out;
  const list = [into ?? []].flat().filter((to) => to.kind === 'class' && to.classId === from.classId), to = list.length === 1 ? list[0] : null;
  const next = to ? timesOf(to) : new Map(list.flatMap((x) => [...timesOf(x).values()]).sort((a, b) => a - b).map((t, i) => [i, t] as const));
  const same = !!to && ruleOf(from) === ruleOf(to), kept = new Set([...next.values()].map(minute)), used = new Set<number>();
  for (const [i, t] of timesOf(from)) {
    if (isSeries(from) && t < now - 2 * HOUR) continue;
    // The same rule: the third time is still the third time. Another rule: the nearest new time that week.
    let at = same ? next.get(i) ?? null : kept.has(minute(t)) ? t : null;
    if (at === null && !same) for (const n of next.values()) if (!used.has(n) && Math.abs(n - t) < 3.5 * DAY && (at === null || Math.abs(n - t) < Math.abs(at - t))) at = n;
    if (at !== null) used.add(at);
    if (at === null || minute(at) !== minute(t)) out.set(minute(t), at);
  }
  return out;
}
type Dates = {
  set?: boolean | 'new'; // the teacher gave the session its time, so its lesson takes it whatever date it had; 'new': only a lesson just chosen does
  moves?: Moves; // the times that moved
  own?: { id: string; next: number | null }; // a time taken out: the series' own lesson goes to the next one
  instead?: { o: Occurrence; id: string | null }; // another lesson (or none) was chosen for this time: the one it had loses its date
};
const lessonKey = (s?: Partial<Session> | null) => (s?.classId && s.itemId ? `${s.classId}/${s.itemId}` : '');
async function lessonDates(was: New[], now: New[], { set = false, moves, own, instead }: Dates) {
  const out: Dated1[] = [];
  const done = new Set<string>();
  const classId = moves?.classId ?? instead?.o.s.classId;
  if (classId && (moves?.to.size || instead)) {
    const list = await getDocs(collection(db, 'classes', classId, 'items')).then((s) => s.docs.map((d) => ({ ...(d.data() as Item), id: d.id })), () => [] as Item[]);
    const shown = instead && lessonOf(instead.o, list);
    for (const i of list) {
      if (!isLesson(i) || !i.schedule?.at) continue;
      let to = moves?.to.get(minute(i.schedule.at));
      if (own && to === null && i.id === own.id && own.next !== null && !list.some((x) => x.id !== i.id && isAt(x, own.next!))) to = own.next;
      if (shown?.id === i.id && instead!.id !== i.id) to = null;
      if (to === undefined) continue;
      done.add(`${classId}/${i.id}`);
      out.push({ ref: doc(db, 'classes', classId, 'items', i.id), from: i.schedule, to: to === null ? null : { ...i.schedule, at: to }, title: i.title });
    }
  }
  for (const key of new Set([...was, ...now].map(lessonKey).filter(Boolean))) {
    if (done.has(key)) continue;
    const before = was.filter((s) => lessonKey(s) === key), after = now.filter((s) => lessonKey(s) === key);
    // A series keeps its lesson where it is; only one just chosen takes a time: the first still to come.
    if (before.length && after.some(isSeries)) continue;
    const [inClass, itemId] = key.split('/');
    const ref = doc(db, 'classes', inClass, 'items', itemId);
    const item = (await getDoc(ref).catch(() => null))?.data();
    if (!item) continue;
    const from = (item.schedule ?? null) as { at?: number } | null;
    const first = (list: New[]) => { const ts = list.map(firstTime).filter((t): t is number => t !== null); return ts.length ? Math.min(...ts) : null; };
    const coming = after.flatMap((s) => [...timesOf(s).values()]).filter((t) => t > Date.now() - 2 * HOUR);
    const at = coming.length ? Math.min(...coming) : first(after), had = first(before);
    const ours = from?.at != null && (from.at === had || before.some((s) => s.start === from.at));
    if (at === (from?.at ?? null) || !(ours || ((set === 'new' ? !before.length : set) && at !== null && at !== had))) continue;
    out.push({ ref, from, to: at === null ? null : { ...from, at }, title: item.title as string });
  }
  return out;
}
// Learners can read their class's sessions, so one is never named after a lesson that is hidden from them: it has the
// class's name, and the lesson's stays beside it for the teacher (lessonOf).
async function openName(s: New): Promise<string> {
  if (s.kind !== 'class' || !s.classId || !s.itemId) return s.title;
  const read = (...path: string[]) => getDoc(doc(db, 'classes', s.classId!, ...path)).then((d) => d.data(), () => undefined), item = await read('items', s.itemId);
  if (!item || item.title !== s.title || !(item.hidden || (item.topicId && (await read('topics', item.topicId))?.hidden))) return s.title;
  return (await read())?.name || 'Class';
}
/** A lesson has just been hidden: the times named after it have the class's name from now on. */
export async function hideNames(c: { id: string; name: string }, item: Pick<Item, 'id' | 'title'>) {
  const named = await getDocs(query(col, where('classId', '==', c.id), where('itemId', '==', item.id)));
  await Promise.all(named.docs.filter((d) => d.data().title === item.title).map((d) => updateDoc(d.ref, { title: c.name })));
}
type Dated1 = { ref: DocumentReference; from: unknown; to: unknown; title?: string };
/** Something else in the same write; `back`: when the change is undone. */
export type Also = (batch: WriteBatch, back: boolean) => void;
type Step = { id: string; from: Session | null; to: Session | null };
const fields = (s: Session): Doc => {
  // gcal is each teacher's own, written only by lib/gcal.ts; live belongs to whoever is in the room.
  const { id: _i, gcal: _g, ...rest } = s;
  return clean(rest);
};
function put(batch: WriteBatch, { id, from, to }: Step) {
  const ref = doc(col, id);
  if (!to) return void (from!.guests?.length ? batch.update(ref, { cancelled: Date.now() }) : batch.delete(ref));
  if (!from) return void batch.set(ref, fields(to));
  const a = fields(from), b = fields(to), patch: Doc = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== 'live' && JSON.stringify(a[k]) !== JSON.stringify(b[k])) patch[k] = k in b ? b[k] : deleteField();
  if (Object.keys(patch).length) batch.update(ref, patch as Partial<Session>);
}
// The sessions and their lessons' dates change in one write. A teacher who may change the session but not
// the lesson still changes the session.
async function change(asked: Step[], how: Dates | null = {}, more?: () => Promise<Dated1[]>, also?: Also): Promise<Undo> {
  const steps = await Promise.all(asked.map(async (s) => ({ ...s, to: s.to && { ...s.to, title: await openName(s.to) } })));
  const some = (k: 'from' | 'to') => steps.flatMap((s) => (s[k] ? [s[k] as Session] : []));
  const dates = [...(how ? await lessonDates(some('from'), some('to'), how) : []), ...((await more?.()) ?? [])];
  const go = async (list: Step[], back: boolean) => {
    const write = (withLessons: boolean) => {
      const batch = writeBatch(db);
      list.forEach((s) => put(batch, s));
      also?.(batch, back);
      if (withLessons) dates.forEach((d) => batch.update(d.ref, { schedule: back ? d.from : d.to }));
      return batch.commit();
    };
    await write(dates.length > 0).catch((e) => {
      if (!dates.length || !list.length || (e as { code?: string })?.code !== 'permission-denied') throw e;
      return write(false);
    });
  };
  await go(steps, false);
  const at = (x: unknown) => (x as Item['schedule'])?.at ?? null;
  return Object.assign(() => go(steps.map(({ id, from, to }) => ({ id, from: to, to: from })), true), { dated: dates.filter((d) => d.title && at(d.from) !== null && at(d.from) !== at(d.to)).map((d) => ({ title: d.title!, at: at(d.to) })) });
}

export async function addSession(s: New) {
  const ref = doc(col);
  await change([{ id: ref.id, from: null, to: { tz: localZone(), ...s, at: Date.now(), id: ref.id } }], { set: true });
  return ref.id;
}
/** Several new ones in one write, with their ids: the times of a class. Doing it again with the same ones makes nothing twice. */
export const addSessions = (list: Session[]): Promise<Undo> => change(list.map((to) => ({ id: to.id, from: null, to })));
/** chose: the teacher saw this time's lesson and said which it is now, also none (the form, the card's Choose). */
export async function saveSession(s: Session, chose = false): Promise<Undo> {
  const now = await getDoc(doc(col, s.id)), from = now.exists() ? ({ ...(now.data() as New), id: s.id } as Session) : s;
  const instead = chose && !isSeries(from) && !isSeries(s) && from.classId && from.classId === s.classId ? { o: timeNo(from, 0), id: s.itemId ?? null } : undefined;
  return change([{ id: s.id, from, to: s }], { set: true, moves: moves(from, movedTimes(from, s)), instead });
}
// The lesson's date goes too, otherwise the timetable reconstructs a deleted session.
export const removeSession = (s: Session): Promise<Undo> => change([{ id: s.id, from: s, to: null }], { moves: moves(s, movedTimes(s, null)) });
// A session made before time zones were kept gets its owner's, once.
export const setSessionZone = (s: Session, tz: string) => updateDoc(doc(col, s.id), { tz });
const without = (s: Session, week: number): Session => ({ ...s, skip: [...new Set([...(s.skip ?? []), week])] });
const moves = (s: Session, to: Moves['to']): Moves | undefined => (s.classId ? { classId: s.classId, to } : undefined);
const timeNo = (s: Session, week: number): Occurrence => { const start = timesOf({ ...s, skip: [] }).get(week) ?? s.start; return { s, start, end: start + s.mins * 60000, week }; };
export function skipWeek(s: Session, week: number): Promise<Undo> {
  const { start } = timeNo(s, week), to = without(s, week), next = [...timesOf(to).values()].find((t) => t > start) ?? null;
  return change([{ id: s.id, from: s, to }], { moves: moves(s, new Map([[minute(start), null]])), own: s.itemId ? { id: s.itemId, next } : undefined });
}
// ------------------------------------------------------------------ cancelled lessons
// A cancelled time is out of the series like one that was removed, so nothing anywhere takes it for a lesson: no video, no
// reminder, no clash, nothing next. `off` says that it is cancelled, for the places that show it, and has what it had.
export type Times = { s: Session; weeks: number[] };
const itemsIn = (classId: string) => getDocs(collection(db, 'classes', classId, 'items')).then((s) => s.docs.map((d) => ({ ...(d.data() as Item), id: d.id })), () => [] as Item[]);
const itemRef = (s: Session, id: string) => doc(db, 'classes', s.classId!, 'items', id);
type One<T extends Times = Times> = (t: T, at: Map<number, number>, items: Item[], dates: Dated1[]) => Session;
async function changeTimes<T extends Times>(list: T[], also: Also | undefined, one: One<T>): Promise<Undo> {
  const items = new Map<string, Item[]>(), dates: Dated1[] = [];
  for (const id of new Set(list.map(({ s }) => s.classId).filter(Boolean) as string[])) items.set(id, await itemsIn(id));
  const steps = list.map((t) => ({ id: t.s.id, from: t.s, to: one(t, timesOf({ ...t.s, skip: [] }), items.get(t.s.classId ?? '') ?? [], dates) }));
  // A lesson's date is written once: from what it was to what it is in the end.
  const once = new Map<string, Dated1>();
  for (const d of dates) once.set(d.ref.path, { ...d, from: once.has(d.ref.path) ? once.get(d.ref.path)!.from : d.from });
  return change(steps, null, async () => [...once.values()], also);
}
type Why = Pick<Off, 'name' | 'holiday'>;
const withOff = (s: Session, why: Why, weeks: number[], items: NonNullable<Off['items']>) => {
  const same = s.off?.find((o) => o.holiday === why.holiday && o.name === why.name), all = { ...same?.items, ...items };
  return [...(s.off ?? []).filter((o) => o !== same), { ...why, weeks: [...(same?.weeks ?? []), ...weeks].sort((a, b) => a - b), ...(Object.keys(all).length ? { items: all } : {}) }];
};
/** These times are cancelled. Their lessons lose the date, and have no time until they get another or this is put back. */
export const cancelTimes = (list: Times[], why: Why = {}, also?: Also): Promise<Undo> => changeTimes(list, also, turnOff(why));
/** The same for several reasons at once: each has its own times, and no time is in two of them. All in one write. */
export function cancelEach(list: { why: Why; times: Times[] }[], also?: Also): Promise<Undo> {
  const by = new Map<string, Times & { parts: { why: Why; weeks: number[] }[] }>();
  for (const { why, times } of list) for (const { s, weeks } of times) { const t = by.get(s.id) ?? { s, weeks: [], parts: [] }; t.weeks.push(...weeks); t.parts.push({ why, weeks }); by.set(s.id, t); }
  return changeTimes([...by.values()], also, ({ s, parts }, at, items, dates) => parts.reduce((now, p) => turnOff(p.why)({ s: now, weeks: p.weeks }, at, items, dates), s));
}
const turnOff = (why: Why): One => ({ s, weeks }, at, items, dates) => {
  const had: NonNullable<Off['items']> = {};
  for (const w of weeks) {
    const item = at.has(w) ? lessonOf({ s, start: at.get(w)! }, items) : undefined;
    if (!item) continue;
    had[w] = { id: item.id, ...(item.schedule?.url ? { url: item.schedule.url } : {}) };
    if (item.schedule?.at) dates.push({ ref: itemRef(s, item.id), from: item.schedule, to: null, title: item.title });
  }
  return { ...s, ...(isSeries(s) ? {} : { itemId: null }), skip: [...new Set([...(s.skip ?? []), ...weeks])].sort((a, b) => a - b), off: withOff(s, why, weeks, had) };
};
/** The lesson a cancelled time had. */
export const lessonHad = (s: Session, week: number) => s.off?.find((o) => o.weeks.includes(week))?.items?.[week];
const withoutOff = (s: Session, weeks: number[]) => { const off = renumbered(s.off ?? [], (w) => (weeks.includes(w) ? undefined : w)); return { ...s, off: off.length ? off : undefined }; };
/** They are on again, with the lessons they had, unless those have another date by now. still: why one stays cancelled. */
export const putBack = (list: Times[], still?: Still, also?: Also): Promise<Undo> => changeTimes(list, also, turnOn(still));
type Still = (s: Session, start: number) => Why | undefined;
const turnOn = (still?: Still): One => ({ s, weeks }, at, items, dates) => {
  let to: Session = withoutOff(s, weeks);
  const back = weeks.filter((w) => { const why = still?.(s, at.get(w) ?? 0), had = lessonHad(s, w); if (why) to = { ...to, off: withOff(to, why, [w], had ? { [w]: had } : {}) }; return !why; });
  to.skip = (s.skip ?? []).filter((w) => !back.includes(w));
  for (const w of back) {
    const had = lessonHad(s, w), item = items.find((i) => i.id === had?.id);
    if (!had || !item || item.schedule?.at || dates.some((d) => d.ref.id === item.id)) continue;
    dates.push({ ref: itemRef(s, item.id), from: item.schedule ?? null, to: { ...item.schedule, ...(had.url ? { url: had.url } : {}), at: at.get(w)! } });
    if (!isSeries(s)) to.itemId = item.id;
  }
  return to;
};
/** Days without lessons have changed (`why` is how they are now): what they cancelled has their name, `back` is on again and
 *  `weeks` are cancelled too. All in one write. */
export const changeOff = (list: (Times & { back: number[] })[], why: Why, still: Still, also: Also): Promise<Undo> => changeTimes(list, also, ({ s, back, weeks }, at, items, dates) => {
  const named: Session = s.off ? { ...s, off: s.off.map((o) => (o.holiday === why.holiday ? { ...o, name: why.name } : o)) } : s;
  const on = back.length ? turnOn(still)({ s: named, weeks: back }, at, items, dates) : named;
  const now = items.map((i) => { const d = dates.find((x) => x.ref.id === i.id); return d ? { ...i, schedule: d.to as Item['schedule'] } : i; });
  return weeks.length ? turnOff(why)({ s: on, weeks }, at, now, dates) : on;
});
/** A cancelled time isn't shown any more, and stays out of the series. */
export const forgetOff = (s: Session, week: number): Promise<Undo> => (isSeries(s) ? change([{ id: s.id, from: s, to: withoutOff(s, [week]) }], null) : removeSession(s));
/** The cancelled times between two moments, only for showing them. */
export const cancelledIn = (list: Session[], from: number, to: number): Occurrence[] => list.flatMap((s) => {
  const of = new Map((s.cancelled ? [] : s.off ?? []).flatMap((off) => off.weeks.map((w) => [w, off] as const)));
  return of.size ? occurrences([{ ...s, skip: [] }], from, to).flatMap((o) => { const off = of.get(o.week); return off ? [{ ...o, s, off }] : []; }) : [];
}).sort((a, b) => a.start - b.start);
/** When a time of it is, also one that is cancelled. */
export const startOf = (s: Session, week: number) => timeNo(s, week).start;
/** Its times from this one on that aren't taken out. */
export const weeksFrom = (s: Session, week: number) => [...timesOf(s).keys()].filter((w) => w >= week);

// A session made from another is its maker's own, also when a colleague made the first: the rules allow nothing else.
const byMe = (s: New): New => (auth.currentUser && auth.currentUser.uid !== s.owner ? { ...s, owner: auth.currentUser.uid, ownerName: auth.currentUser.displayName || s.ownerName } : s);
/** A series in two at one of its times: `before` keeps its id, its invitations and its place in other calendars, and ends
 *  there; `after` is the rest as a session of its own. */
export type Cut = { before: Session; after: New };
/** own, className: the lesson the series names, and its class. That lesson is for one time only, and goes with it. */
export function cutAt(s: Session, week: number, own?: Pick<Item, 'title' | 'schedule'>, className?: string): Cut {
  const { before, after } = cutSeries(s, week);
  const when = own?.schedule?.at, far = (t: number) => Math.abs(t - when!);
  const later = when != null && ([...timesOf({ ...s, skip: [] })].sort((a, b) => far(a[1]) - far(b[1]))[0]?.[0] ?? 0) >= week;
  // The part without the lesson isn't named after it either (titleOf).
  const without = noLesson(s, own, className);
  return {
    before: { ...s, ...before, ...(later ? without : {}) },
    after: { ...likeIt(s), ...after, ...(later ? {} : without) },
  };
}
const noLesson = (s: New, own?: Pick<Item, 'title'>, className?: string) => ({ itemId: null, title: own && className && own.title === s.title ? className : s.title });
/** A session of its own, for some of the times of another: the same people, who haven't been told about it yet. */
function likeIt(s: Session): New {
  const { id, at: _a, gcal: _g, cancelled: _c, ...rest } = s;
  return { ...rest, tz: zoneOf(s), weeks: 1, live: null, gone: [], ...(s.guests ? { guests: s.guests.map(({ email, name }) => ({ email, ...(name ? { name } : {}) })) } : {}), from: id };
}
/** This time and the ones after: the series ends before it, and what comes instead (none: it was taken out) starts in the
 *  same write, with the later lessons. */
export async function changeFrom(s: Session, cut: Cut, to: New | New[] | null, went?: Went): Promise<{ id: string; undo: Undo }> {
  const list = [to ?? []].flat().map((x) => ({ x, ref: doc(col) }));
  const undo = await change([
    { id: s.id, from: s, to: cut.before },
    ...list.map(({ x, ref }) => ({ id: ref.id, from: null, to: { ...byMe(x), from: s.id, at: Date.now(), id: ref.id } })),
  ], { set: 'new', moves: moves(s, went ? stillTo(went) : movedTimes(cut.after, list[0]?.x ?? null)) });
  return { id: list[0]?.ref.id ?? '', undo };
}
const stillTo = (went: Went) => new Map(went.filter(([a, b]) => a >= Date.now() - 2 * HOUR && minute(a) !== minute(b)).map(([a, b]) => [minute(a), b]));
/** A repeating session was dragged from a to b, or made longer: with `cut` from there on, else every time. In a week of
 *  several days only the day that was dragged changes. When the others can't stay in one rule with it, that day gets a
 *  session of its own. own, className: as for cutAt. */
export async function dragFrom(s: Session, a: number, b: number, mins: number, cut?: Cut, own?: Pick<Item, 'title' | 'schedule'>, className?: string): Promise<Undo> {
  const base = cut ? cut.after : s, { moved, rest, went } = dragDay(base, a, b, mins !== s.mins);
  if (!rest) return cut ? (await changeFrom(s, cut, { ...base, ...moved, mins }, went)).undo : change([{ id: s.id, from: s, to: { ...s, ...moved, mins } }], { moves: moves(s, stillTo(went)) });
  // The lesson the series names goes with its own day.
  const at = own?.schedule?.at, near = at == null ? undefined : [...went].sort((x, y) => Math.abs(x[0] - at) - Math.abs(y[0] - at))[0], without = noLesson(base, own, className);
  const goes = !!near && [...timesOf({ ...base, ...moved, skip: [] }).values()].some((t) => minute(t) === minute(near[1]));
  const day: New = { ...(cut ? base : likeIt(s)), ...moved, mins, ...(base.itemId && !goes ? without : {}) }, others = { ...base, ...rest, ...(goes ? without : {}) };
  if (cut) return (await changeFrom(s, cut, [day, others], went)).undo;
  const ref = doc(col);
  return change([{ id: s.id, from: s, to: { ...others, id: s.id } }, { id: ref.id, from: null, to: { ...byMe(day), from: s.id, at: Date.now(), id: ref.id } }], { set: 'new', moves: moves(s, stillTo(went)) });
}
// ------------------------------------------------------------------ a series and what was split off it
/** A series with its parts: what “This one and the ones after” made of it, and the times that were moved on their own. */
export function partsOf(s: Session, list: Session[]): Session[] {
  const all = list.some((x) => x.id === s.id) ? list : [...list, s], keys = new Set([s.id, ...(s.from ? [s.from] : [])]);
  for (let n = 0; n !== keys.size; ) { n = keys.size; for (const x of all) if (x.from && (keys.has(x.id) || keys.has(x.from))) keys.add(x.id).add(x.from); }
  return all.filter((x) => keys.has(x.id) && x.kind === s.kind && (x.classId ?? null) === (s.classId ?? null) && !x.cancelled);
}
/** Its times that haven't started, those that are cancelled too. */
const ahead = (s: Session, now: number) => { const off = new Set((s.off ?? []).flatMap((o) => o.weeks)); return [...timesOf({ ...s, skip: (s.skip ?? []).filter((w) => !off.has(w)) })].filter(([, t]) => t > now); };
/** The lessons of a series that were moved on their own, and haven't been taught: none that another series here had. */
export const movedByHand = (s: Session, list: Session[], from = Date.now()) => {
  const parts = partsOf(s, list), others = new Set(parts.filter((x) => x.id !== s.id && isSeries(x) && occurrences([x], Date.now(), Date.now() + 400 * DAY).length).map((x) => x.id));
  return parts.filter((x) => x.id !== s.id && !isSeries(x) && !x.off?.length && x.start >= from && x.start > Date.now() && !others.has(x.from ?? '')).sort((a, b) => a.start - b.start);
};
/** The times of a class from `day` on are these now: the series ends before them, and what it had cancelled or taken out on a
 *  day that is still one of its days stays so. `moved` goes too, and its lessons take the nearest new time. */
export function newTimes(s: Session, from: number, list: Pick<Session, 'start' | 'mins' | 'tz' | 'repeat'>[], more: Partial<Session>, moved: Session[], own?: Pick<Item, 'title' | 'schedule'>, className?: string, off: (x: Session) => Session = (x) => x): Promise<Undo> {
  const first = [...timesOf({ ...s, skip: [] })].find(([, t]) => t >= from)?.[0], over = first === undefined;
  // All its times come before that day: they stay, and the new ones are added.
  const cut = over ? { before: s, after: { ...likeIt(s), ...noLesson(s, own, className), skip: [], off: undefined } } : first ? cutAt(s, first, own, className) : undefined, base: New = cut ? cut.after : s;
  // The day a lesson was moved from has its lesson again.
  const at = timesOf({ ...base, skip: [] }), cancelled = new Set((base.off ?? []).flatMap((o) => o.weeks)), back = new Set<number>(), left = new Map<string, number>();
  for (const x of moved) { const w = (base.skip ?? []).filter((i) => !cancelled.has(i) && !back.has(i) && Math.abs((at.get(i) ?? 0) - x.start) < 7 * DAY).sort((a, b) => Math.abs(at.get(a)! - x.start) - Math.abs(at.get(b)! - x.start))[0]; if (w !== undefined) { back.add(w); left.set(x.id, at.get(w)!); } }
  const was = { ...base, skip: (base.skip ?? []).filter((i) => !back.has(i)) }, lesson = own?.schedule?.at;
  const near = list.map((x) => Math.min(...[...timesOf({ ...base, ...x, skip: [] } as New).values()].map((t) => Math.abs(t - (lesson ?? 0))))), named = lesson == null ? 0 : near.indexOf(Math.min(...near));
  const to = list.map((x, i): New => ({ ...(i || cut ? { ...base, ...(cut ? {} : likeIt(s)) } : s), ...x, ...keepSkips(was, x, 0), ...more, ...(i === named ? {} : noLesson(s, own, className)) })).map((x) => off({ ...x, id: '' }));
  const ids = to.map((_, i) => (i || cut ? doc(col).id : s.id)), went = over ? new Map<number, number | null>() : movedTimes({ ...base, skip: was.skip }, to), used = new Set([...went.values()]);
  // A lesson that was moved goes where the time it left goes now, or to the nearest new time that nobody else has.
  for (const x of moved) {
    const from = left.get(x.id), there = from === undefined ? undefined : went.has(minute(from)) ? went.get(minute(from)) : from;
    const next = there ?? to.flatMap((n) => [...timesOf(n).values()]).filter((t) => Math.abs(t - x.start) < 3.5 * DAY).sort((a, b) => Math.abs(a - x.start) - Math.abs(b - x.start)).find((t) => !used.has(t));
    went.set(minute(x.start), next ?? null); if (next) used.add(next);
  }
  return change([
    ...(cut ? [{ id: s.id, from: s, to: cut.before }] : []),
    ...to.map((x, i) => (ids[i] === s.id ? { id: s.id, from: s, to: { ...x, id: s.id } as Session } : { id: ids[i], from: null, to: { ...byMe(x), from: s.id, at: Date.now(), id: ids[i] } as Session })),
    ...moved.map((x) => ({ id: x.id, from: x, to: null })),
  ], { set: 'new', moves: moves(s, went) });
}
/** Every lesson still to come of these sessions goes, in one write. What was taught stays. */
export function endSessions(list: Session[], ownOf: (s: Session) => Pick<Item, 'title' | 'schedule'> | undefined = () => undefined, className?: string, now = Date.now()): Promise<Undo> {
  const gone = new Map<number, null>(), steps: Step[] = [];
  for (const s of list) {
    const to = ahead(s, now);
    if (!to.length) continue;
    for (const [, t] of to) gone.set(minute(t), null);
    steps.push({ id: s.id, from: s, to: [...timesOf(s).values()].some((t) => t <= now) ? cutAt(s, to[0][0], ownOf(s), className).before : null });
  }
  return change(steps, { moves: list[0] ? moves(list[0], gone) : undefined });
}
/** How many of its times are over already, from its time number `from` on. */
export const timesOver = (s: Session, from = 0, now = Date.now()) => [...timesOf(s)].filter(([i, t]) => i >= from && t + s.mins * 60000 <= now).length;
/** Whether this is the first, or the last, of the times it happens. */
export const placeIn = (o: Occurrence) => { const all = [...timesOf(o.s).keys()]; return { first: all[0] === o.week, last: all[all.length - 1] === o.week }; };
/** The first thing already in the calendar while a session happens: now, or in the next eight weeks it repeats. */
export function clashOf(s: Pick<Session, 'start' | 'mins' | 'repeat' | 'tz'>, others: Session[], now = Date.now()): { o: Occurrence; start: number } | undefined {
  const end = s.start + 56 * DAY;
  const theirs = occurrences(others, s.start, end);
  for (const a of occurrences([{ ...s, id: '' } as Session], Math.max(s.start, now), end)) for (const o of theirs) if (o.start < a.end && a.start < o.end) return { o, start: a.start };
}
// One occurrence moves atomically with its replacement. If the new event cannot be saved,
// the old week is still present in the original series. The replacement says which lesson it has now.
export async function replaceOccurrence(series: Session, week: number, replacement: New) {
  const ref = doc(col), o = timeNo(series, week), stays = replacement.kind === 'class' && replacement.classId === series.classId;
  const undo = await change([
    { id: ref.id, from: null, to: { tz: localZone(), ...byMe(replacement), from: series.id, at: Date.now(), id: ref.id } },
    { id: series.id, from: series, to: without(series, week) },
  ], {
    set: 'new',
    moves: moves(series, new Map(stays && minute(replacement.start) === minute(o.start) ? [] : [[minute(o.start), stays ? replacement.start : null]])),
    instead: series.kind === 'class' && series.classId ? { o, id: stays ? replacement.itemId ?? null : null } : undefined,
  });
  return { id: ref.id, undo };
}
/** Gives one time of a class its lesson: the lesson takes that date, and the one it had before loses it. */
export function giveLesson(o: Occurrence, item: Pick<Item, 'id'>): Promise<Undo> {
  const ref = doc(db, 'classes', o.s.classId!, 'items', item.id);
  return change([], { instead: { o, id: item.id } }, async () => {
    const from = ((await getDoc(ref)).data()?.schedule ?? null) as object | null;
    return [{ ref, from, to: { ...from, at: o.start } }];
  });
}
export const setSessionLive = (s: Session, live: Session['live']) => updateDoc(doc(col, s.id), { live });

// Every time a session happens between two moments. Each week is at the same wall-clock time
// in the session's own time zone, so a weekly class does not drift when the clocks change.
export const zoneOf = (s: Pick<Session, 'tz'>) => (s.tz && validZone(s.tz) ? s.tz : localZone());
export function occurrences(list: Session[], from: number, to: number): Occurrence[] {
  const out: Occurrence[] = [];
  for (const s of list) {
    if (s.cancelled) continue;
    const len = s.mins * 60000;
    const tz = zoneOf(s);
    eachTime(
      s,
      tz,
      (w, start) => {
        if (start > to) return false;
        if (start + len < from || s.skip?.includes(w)) return;
        out.push({ s, start, end: start + len, week: w });
      },
      from - len,
    );
  }
  return out.sort((a, b) => a.start - b.start);
}
// ------------------------------------------------------------------ which lesson a time is for
// One answer for Home, Classes, a class's page, Calendar, the learner's Home and Start teaching. Nothing is saved: it is
// worked out from the sessions and the lessons' own dates.
type Dated = Pick<Item, 'id' | 'type' | 'schedule' | 'order'>;
const isLesson = (i: Partial<Item>) => (i.type ?? 'lesson') === 'lesson'; // the oldest have no kind
const isAt = (i: Pick<Item, 'type' | 'schedule'>, t: number) => isLesson(i) && !!i.schedule?.at && minute(i.schedule.at) === minute(t);
const inOrder = (a: Pick<Item, 'id' | 'order'>, b: Pick<Item, 'id' | 'order'>) => a.order - b.order || (a.id < b.id ? -1 : 1);
const mondayOf = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
/** The lesson of one time of a class: the one dated to it (the first in the list, unless the session names one of them), or
 *  the one the session names. A repeating session's is for one time only, in the week of that lesson's own date.
 *  None: no lesson yet. */
export function lessonOf<T extends Dated>(o: Pick<Occurrence, 's' | 'start'>, items: T[] | undefined): T | undefined {
  const { s, start } = o;
  if (s.kind !== 'class' || !items) return undefined;
  const own = s.itemId ? items.find((i) => i.id === s.itemId) : undefined;
  if (own && isAt(own, start)) return own;
  const dated = items.filter((i) => isAt(i, start)).sort(inOrder)[0];
  if (dated || !own || !isSeries(s)) return dated ?? own;
  const at = own.schedule?.at, week = at ? mondayOf(at) : 0;
  if (!at || week !== mondayOf(start)) return undefined;
  const far = (t: number) => Math.abs(t - at);
  const near = occurrences([s], week, week + 8 * DAY).filter((x) => mondayOf(x.start) === week).sort((a, b) => far(a.start) - far(b.start))[0];
  return near?.start === start ? own : undefined;
}
/** Lessons with a date that no time of their class shows, between two moments. They are times of their own. */
export function loneLessons<T extends Dated>(sessions: Session[], items: T[] | undefined, classId: string, from: number, to: number): T[] {
  const list = (items ?? []).filter((i) => isLesson(i) && i.schedule?.at && i.schedule.at >= from && i.schedule.at < to);
  if (!list.length) return list;
  const mine = sessions.filter((s) => s.classId === classId && s.kind === 'class' && !s.cancelled), dates = list.map((i) => i.schedule!.at);
  const times = [...occurrences(mine, Math.min(...dates) - 8 * DAY, Math.max(...dates) + 8 * DAY), ...mine.filter((s) => s.itemId && !isSeries(s))].map((x) => ('s' in x ? x : { s: x, start: x.start }));
  const shown = new Set(times.map((o) => lessonOf(o, items)?.id));
  return list.filter((i) => !shown.has(i.id));
}
/** The time a lesson is taught at, if its class has one for it. */
export function timeOf(item: Dated, sessions: Session[]): Occurrence | undefined {
  const at = item.schedule?.at, ones = sessions.filter((s) => s.itemId === item.id && !isSeries(s) && !s.cancelled);
  const times = [...(at ? occurrences(sessions, at - 8 * DAY, at + 8 * DAY) : []), ...ones.map((s) => ({ s, start: s.start, end: s.start + s.mins * 60000, week: 0 }))];
  return times.find((o) => isAt(item, o.start) && lessonOf(o, [item])) ?? times.find((o) => lessonOf(o, [item]));
}
/** A session's name for one of its times. One named after its own lesson has the class's name in the other weeks. */
export function titleOf(o: Occurrence, items: Pick<Item, 'id' | 'type' | 'schedule' | 'order' | 'title'>[] | undefined, className?: string): string {
  const own = o.s.kind === 'class' && o.s.itemId ? items?.find((i) => i.id === o.s.itemId) : undefined;
  return own && className && own.title === o.s.title && lessonOf(o, items)?.id !== own.id ? className : o.s.title;
}
export type Coming<T extends Dated = Item> = { key: string; at: number; end: number; classId?: string; item?: T; o?: Occurrence };
/** A lesson taught live: when it ended. */
export type Had = { itemId: string; ended: number };
/** It was this time's lesson: it ended during it, or a teacher who started early ended it up to a quarter of an hour before. */
const wasHad = (x: Coming<Dated>, had?: Had) => !!had && x.item?.id === had.itemId && had.ended >= x.at - 15 * 60_000;
/** What comes next, soonest first: the times in the calendar with their lessons, and lessons with a time of their own (two hours each). */
export function comingUp<T extends Dated>(sessions: Session[], items: Record<string, T[]>, now = Date.now(), ahead = 60 * DAY, /** For each class, the lesson it had last (hadIn in live.ts). */ had: Record<string, Had | undefined> = {}): Coming<T>[] {
  const times: Coming<T>[] = occurrences(sessions, now, now + ahead).filter((o) => o.end > now)
    .map((o) => ({ key: 's' + o.s.id + o.start, at: o.start, end: o.end, classId: o.s.classId ?? undefined, item: lessonOf(o, items[o.s.classId ?? '']), o }));
  const lone: Coming<T>[] = Object.entries(items).flatMap(([classId, list]) => loneLessons(sessions, list, classId, now - 2 * HOUR, Infinity)
    .map((item) => ({ key: 'l' + classId + item.id, at: item.schedule!.at, end: item.schedule!.at + 2 * HOUR, classId, item })));
  return [...times, ...lone].filter((x) => !wasHad(x, had[x.classId ?? ''])).sort((a, b) => a.at - b.at || Number(!a.item) - Number(!b.item));
}
/** “Next · Today, 18:00”, or “Now · 18:00” while it is on: the same words everywhere. */
export const whenNext = (x: Pick<Coming, 'at' | 'o'>, next = 'Next') => ((x.o ? isNow(x.o) : x.at <= Date.now()) ? `Now · ${time(x.at)}` : `${next} · ${dayAndTime(x.at)}`);
export const FROM_LIST = 'the next lesson in your list';
/** Only a suggestion, for a time without a lesson: the next one in the list that has no date yet, after the last one taught.
 *  taught: the lesson last taught live (taughtIn in live.ts), which has no date to say so. */
export function suggested<T extends Dated & Pick<Item, 'topicId'>>(items: T[] | undefined, topics: Pick<Topic, 'id' | 'order'>[], now = Date.now(), taught?: string): T | undefined {
  const place = new Map([...topics].sort((a, b) => a.order - b.order).map((t, i) => [t.id, i]));
  const of = (i: T) => (i.topicId ? place.get(i.topicId) : undefined) ?? place.size;
  const list = (items ?? []).filter((i) => isLesson(i)).sort((a, b) => of(a) - of(b) || inOrder(a, b));
  const last = list.map((i) => i.id === taught || (!!i.schedule?.at && i.schedule.at < now)).lastIndexOf(true), free = (i: T) => !i.schedule?.at && i.id !== taught;
  return list.slice(last + 1).find(free) ?? list.find(free);
}
const untouched = new Map<string, boolean>();
/** Whether a class's lesson has nothing in it yet: then it is offered to write (WRITE_IT), not to teach. Its count of tasks leaves
 *  out hidden ones and counts the empty one a new lesson opens with, so its tasks are looked at. */
export function useNotWritten(classId?: string, item?: Pick<Item, 'id' | 'type' | 'taskCount'>): boolean {
  const count = item?.type === 'lesson' ? item.taskCount ?? 0 : 2, key = classId && item && count < 2 ? `classes/${classId}/items/${item.id}/tasks` : '', [, told] = useState(0);
  useEffect(() => {
    if (!key) return;
    let on = true;
    getDocs(query(collection(db, key), limit(2))).then((s) => { untouched.set(key, !s.metadata.fromCache && s.docs.every((d) => untouchedStart(d.data()))); if (on) told((n) => n + 1); }, () => {});
    return () => { on = false; };
  }, [key, count]);
  return !!key && (untouched.get(key) ?? item?.taskCount === 0);
}
export const WRITE_IT = 'Write the lesson';
export const NO_DATE = 'Next lesson · No date yet';
type Made = { createdAt?: { toMillis?: () => number } };
/** With no time set in any class: the class with the newest lesson that has no date yet. Which of its lessons is next is
 *  for `suggested` to say, as on the class's own page. */
export const classWithNext = <C extends { id: string }, T extends Dated>(classes: C[], items: Record<string, T[] | undefined>): C | undefined => {
  const newest = (c: C) => Math.max(-1, ...(items[c.id] ?? []).filter((i) => isLesson(i) && !i.schedule?.at).map((i) => (i as T & Made).createdAt?.toMillis?.() ?? 0));
  return classes.map((c) => ({ c, at: newest(c) })).filter((x) => x.at >= 0).sort((a, b) => b.at - a.at)[0]?.c;
};
/** The one lesson to teach next, the same on Home, in Classes and on the class's page: the lesson at the next time, or the
 *  next one in the class's list (`fromList`). `loaded`: false while that list's topics come in. */
export function useNextToTeach<C extends { id: string }, T extends Dated & Pick<Item, 'topicId'>>(classes: C[], items: Record<string, T[] | undefined>, next: Coming<T> | undefined, taught: Record<string, string | undefined>, on = true): { c?: C; item?: T; fromList: boolean; loaded: boolean } {
  const c = !on ? undefined : next ? classes.find((x) => x.id === next.classId) : classWithNext(classes, items), fromList = !!c && !next?.item, topics = useClassTopics(fromList ? c.id : undefined);
  return { c, item: next?.item ?? (c && topics ? suggested(items[c.id], topics, undefined, taught[c.id]) : undefined), fromList, loaded: !fromList || !!topics };
}
/** The same suggestion for each class that has a time without a lesson. A class is left out while its topics come in. */
export function useSuggested<T extends Dated & Pick<Item, 'topicId'>>(classIds: string[], items: Record<string, T[] | undefined>, taught: Record<string, string | undefined>): Record<string, T | undefined> {
  const [topics, setTopics] = useState<Record<string, Topic[]>>({});
  // Only a class whose lessons are in topics has to say in which order they come.
  const key = classIds.filter((id) => items[id]?.some((i) => i.topicId)).sort().join(',');
  useEffect(() => {
    const offs = key.split(',').filter(Boolean).map((id) => onSnapshot(collection(db, 'classes', id, 'topics'),
      (s) => { const list = s.docs.map((d) => ({ ...(d.data() as Topic), id: d.id })); setTopics((m) => ({ ...m, [id]: list })); }, () => setTopics((m) => ({ ...m, [id]: [] }))));
    return () => offs.forEach((o) => o());
  }, [key]);
  return Object.fromEntries(classIds.map((id) => [id, items[id]?.some((i) => i.topicId) && !topics[id] ? undefined : suggested(items[id], topics[id] ?? [], undefined, taught[id])]));
}
// On now, or starting within the next minutes: the time to start or join.
export const isNow = (o: Occurrence, early = 10) => Date.now() >= o.start - early * 60000 && Date.now() <= o.end;

// A teacher's sessions: their own, their classes', and meetings they were invited to.
export const useTeacherSessions = (uid?: string, classIds: string[] = []) => useTeacherSessionsState(uid, classIds).sessions;
/** The same, with whether every part has answered (one that can't be read counts as empty). */
export function useTeacherSessionsState(uid?: string, classIds: string[] = []) {
  const key = classIds.slice().sort().join(','), names = () => ['own', 'invited', ...(key ? key.split(',').map((id) => 'c:' + id) : [])];
  const [parts, setParts] = useState<Record<string, Session[]>>(() => (uid ? allKnown('sessions', names()) : {}));
  useEffect(() => {
    setParts(uid ? allKnown('sessions', names()) : {});
    if (!uid) return;
    const offs: Unsubscribe[] = [];
    const on = (name: string, q: ReturnType<typeof query>) =>
      offs.push(onSnapshot(q, (s) => { const list = keepKnown(`sessions ${name}`, s.docs.map((d) => ({ ...(d.data() as Omit<Session, 'id'>), id: d.id }))); setParts((p) => ({ ...p, [name]: list })); }, () => { keepKnown(`sessions ${name}`, undefined); setParts((p) => ({ ...p, [name]: [] })); }));
    on('own', query(col, where('owner', '==', uid)));
    on('invited', query(col, where('attendees', 'array-contains', uid)));
    const ids = key ? key.split(',') : [];
    // One listener per class, so the security rules can check each class.
    for (const id of ids) on('c:' + id, query(col, where('classId', '==', id)));
    return () => offs.forEach((o) => o());
  }, [uid, key]);
  const sessions = useMemo(() => {
    if (!uid) return [];
    const allowed = new Set(['own', 'invited', ...classIds.map((id) => 'c:' + id)]);
    const m = new Map<string, Session>();
    Object.entries(parts).filter(([name]) => allowed.has(name)).flatMap(([, list]) => list).forEach((s) => m.set(s.id, s));
    return [...m.values()].filter((s) => !s.cancelled);
  }, [parts, uid, key]);
  return { sessions, loaded: ['own', 'invited', ...classIds.map((id) => 'c:' + id)].every((k) => parts[k]) };
}
// A learner's: their class's sessions.
export function useClassSessions(classId?: string) {
  return useClassSessionsState(classId) ?? NONE;
}
const NONE: Session[] = [];
/** When a class has its next session in the Calendar: “Next lesson” in the date boxes (DateField.tsx). */
export const nextLessonAt = (sessions: Session[], now = Date.now()) => occurrences(sessions, now, now + 60 * DAY).filter((o) => o.s.kind === 'class' && o.start > now).sort((a, b) => a.start - b.start)[0]?.start;
export function useNextLesson(classId?: string) {
  const sessions = useClassSessions(classId);
  return useMemo(() => nextLessonAt(sessions), [sessions]);
}
/** A class's sessions and lessons as they are saved now. */
export async function classNow(classId: string): Promise<{ sessions: Session[]; items: Item[] }> {
  const [sessions, items] = await Promise.all([getDocs(query(col, where('classId', '==', classId))), getDocs(collection(db, 'classes', classId, 'items'))]);
  return { sessions: sessions.docs.map((d) => ({ ...(d.data() as Omit<Session, 'id'>), id: d.id })).filter((x) => !x.cancelled), items: items.docs.map((d) => ({ ...(d.data() as Item), id: d.id })) };
}
/** The same, null until they are in (none, when they can't be read). */
export function useClassSessionsState(classId?: string) {
  const [list, setList] = useState<Session[] | null>(() => (classId ? lastKnown(`class sessions ${classId}`) ?? null : null));
  useEffect(() => {
    setList(classId ? lastKnown(`class sessions ${classId}`) ?? null : null);
    if (!classId) return;
    return onSnapshot(
      query(col, where('classId', '==', classId)),
      (s) => setList(keepKnown(`class sessions ${classId}`, s.docs.map((d) => ({ ...(d.data() as Omit<Session, 'id'>), id: d.id })).filter((x) => !x.cancelled))),
      () => (keepKnown(`class sessions ${classId}`, undefined), setList([])),
    );
  }, [classId]);
  return list;
}

/** A class's topics, for the order of its lessons; null until they are in. */
export function useClassTopics(classId?: string) {
  const [of, setOf] = useState<{ id: string; list: Topic[] } | null>(null);
  useEffect(() => {
    if (!classId) return;
    return onSnapshot(collection(db, 'classes', classId, 'topics'), (s) => setOf({ id: classId, list: keepKnown(`topics ${classId}`, s.docs.map((d) => ({ ...(d.data() as Topic), id: d.id }))) }), () => setOf({ id: classId, list: [] }));
  }, [classId]);
  return classId ? (of?.id === classId ? of.list : lastKnown<Topic[]>(`topics ${classId}`) ?? null) : null;
}
/** A lesson was given another date, or none: a single session it was chosen for lets it go, so it is in one place. */
export async function letGo(sessions: Session[], itemId: string, at: number | null) {
  const from = sessions.filter((s) => s.itemId === itemId && !isSeries(s) && (at === null || minute(s.start) !== minute(at)));
  await Promise.all(from.map((s) => updateDoc(doc(col, s.id), { itemId: null }).catch(() => {})));
}

export const dayKey = (t: number) => new Date(t).toDateString();
export const timeText = (t: number) => said(t, { hour: 'numeric', minute: '2-digit' });
export const whenText = (t: number) => dayAndTime(t);

// Each teacher's time zone, kept on their profile and in zones/{uid}, which colleagues can read
// (so a meeting can show "12:00 PM for Sam, London"). Written only when it changes.
export function saveMyZone(uid: string) {
  if (isSupportTab()) return;
  const tz = localZone();
  const key = `${uid}:${tz}`;
  try {
    if (localStorage.getItem('ll.tz.saved') === key) return;
  } catch {
    /* private window */
  }
  void Promise.all([updateDoc(doc(db, 'users', uid), { tz }), setDoc(doc(db, 'zones', uid), { tz, at: Date.now() })])
    .then(() => {
      try {
        localStorage.setItem('ll.tz.saved', key);
      } catch {
        /* private window */
      }
    })
    .catch(() => {});
}
const zoneCache = new Map<string, Promise<string | null>>();
export function useZones(uids: string[]) {
  const [z, setZ] = useState<Record<string, string>>({});
  const key = [...new Set(uids)].sort().join(',');
  useEffect(() => {
    if (!key) return;
    let live = true;
    const ids = key.split(',');
    void Promise.all(
      ids.map((id) => {
        if (!zoneCache.has(id)) zoneCache.set(id, getDoc(doc(db, 'zones', id)).then((d) => (d.exists() && validZone(d.data().tz) ? String(d.data().tz) : null), () => null));
        return zoneCache.get(id)!.then((tz) => [id, tz] as const);
      }),
    ).then((all) => live && setZ(Object.fromEntries(all.filter(([, tz]) => tz)) as Record<string, string>));
    return () => {
      live = false;
    };
  }, [key]);
  return z;
}
