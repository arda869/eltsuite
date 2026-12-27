import { collection, deleteField, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where, writeBatch, type DocumentReference, type Unsubscribe, type WriteBatch } from 'firebase/firestore';
import { isSupportTab } from './proxy';
import { useEffect, useMemo, useState } from 'react';
import { dayAndTime } from './days';
import { db } from './firebase';
import { firstTime } from './series';
import { localZone, validZone } from './tz';
import { eachTime, isSeries, type Repeat } from './repeat';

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
  // A meeting's guests from outside: emailed a link and a calendar invitation (scripts/mail.mjs),
  // and again when it changes. h: what the last email said; gone: taken off, to be told.
  guests?: Guest[];
  gone?: Guest[];
  hasGuests?: boolean;
  cancelled?: number; // taken out, with guests still to be told; the mail job then deletes it
  online: boolean;
  video?: { kind: 'eltsuite' | 'meet' | 'teams' | 'zoom' | 'link'; url?: string; by?: string } | null; // online in another tool (lib/meetings.ts)
  place?: string; // in person: where
  attendees?: string[]; // meeting: colleagues' uids
  names?: Record<string, string>;
  notes?: string;
  skip?: number[]; // weeks (0-based) taken out of a weekly session
  live?: { url: string; room: string; at: number; by: string; byName: string } | null;
  gcal?: Record<string, { id: string; h: string; at?: number } | null>; // each teacher's Google Calendar event (see lib/gcal.ts)
  guest?: string; // a meeting's link for people without ELT Suite: callLinks/<code>, pointed at the room when it starts
  at?: number;
};
export type Guest = { email: string; name?: string; h?: string; sent?: number };
export type Occurrence = { s: Session; start: number; end: number; week: number }; // week: the time's number in its series
export { isSeries };

const col = collection(db, 'sessions');

const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
type New = Omit<Session, 'id'>;
type Doc = Record<string, unknown>;
/** Puts everything a change wrote back as it was: the sessions, and the dates of their lessons. */
export type Undo = () => Promise<void>;

// A lesson in a session shows the session's first time, on the class page and the learners' home too.
// Changes keep that date right: the lesson it was moved from loses it, a time taken out is no longer it.
// A date the teacher set another way is left alone, and so is everything else about the lesson.
const lessonKey = (s?: Partial<Session> | null) => (s?.classId && s.itemId ? `${s.classId}/${s.itemId}` : '');
async function lessonDates(was: New[], now: New[], set: boolean | 'new') {
  const out: { ref: DocumentReference; from: unknown; to: unknown }[] = [];
  for (const key of new Set([...was, ...now].map(lessonKey).filter(Boolean))) {
    const [classId, itemId] = key.split('/');
    const ref = doc(db, 'classes', classId, 'items', itemId);
    const item = (await getDoc(ref).catch(() => null))?.data();
    if (!item) continue;
    const from = (item.schedule ?? null) as { at?: number } | null;
    const before = was.filter((s) => lessonKey(s) === key), after = now.filter((s) => lessonKey(s) === key);
    const first = (list: New[]) => { const ts = list.map(firstTime).filter((t): t is number => t !== null); return ts.length ? Math.min(...ts) : null; };
    const at = first(after), had = first(before);
    const ours = from?.at != null && (from.at === had || before.some((s) => s.start === from.at));
    if (at === (from?.at ?? null) || !(ours || ((set === 'new' ? !before.length : set) && at !== null && at !== had))) continue;
    out.push({ ref, from, to: at === null ? null : { ...from, at } });
  }
  return out;
}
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
// set: the teacher gave the session its time, so its lesson takes it whatever date it had; 'new': only a lesson just chosen does.
async function change(steps: Step[], set: boolean | 'new' = false): Promise<Undo> {
  const some = (k: 'from' | 'to') => steps.flatMap((s) => (s[k] ? [s[k] as Session] : []));
  const dates = await lessonDates(some('from'), some('to'), set);
  const go = async (list: Step[], back: boolean) => {
    const write = (withLessons: boolean) => {
      const batch = writeBatch(db);
      list.forEach((s) => put(batch, s));
      if (withLessons) dates.forEach((d) => batch.update(d.ref, { schedule: back ? d.from : d.to }));
      return batch.commit();
    };
    await write(dates.length > 0).catch((e) => {
      if (!dates.length || (e as { code?: string })?.code !== 'permission-denied') throw e;
      return write(false);
    });
  };
  await go(steps, false);
  return () => go(steps.map(({ id, from, to }) => ({ id, from: to, to: from })), true);
}

export async function addSession(s: New) {
  const ref = doc(col);
  await change([{ id: ref.id, from: null, to: { tz: localZone(), ...s, at: Date.now(), id: ref.id } }], true);
  return ref.id;
}
export async function saveSession(s: Session): Promise<Undo> {
  const now = await getDoc(doc(col, s.id));
  return change([{ id: s.id, from: now.exists() ? ({ ...(now.data() as New), id: s.id } as Session) : s, to: s }], true);
}
// The lesson's date goes too, otherwise the timetable reconstructs a deleted session.
// A moved occurrence does not own the series' original lesson date.
export const removeSession = (s: Session): Promise<Undo> => change([{ id: s.id, from: s, to: null }]);
// A session made before time zones were kept gets its owner's, once.
export const setSessionZone = (s: Session, tz: string) => updateDoc(doc(col, s.id), { tz });
const without = (s: Session, week: number): Session => ({ ...s, skip: [...new Set([...(s.skip ?? []), week])] });
export const skipWeek = (s: Session, week: number): Promise<Undo> => change([{ id: s.id, from: s, to: without(s, week) }]);
// One occurrence moves atomically with its replacement. If the new event cannot be saved,
// the old week is still present in the original series.
export async function replaceOccurrence(series: Session, week: number, replacement: New) {
  const ref = doc(col);
  const undo = await change([
    { id: ref.id, from: null, to: { tz: localZone(), ...replacement, at: Date.now(), id: ref.id } },
    { id: series.id, from: series, to: without(series, week) },
  ], 'new');
  return { id: ref.id, undo };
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
// On now, or starting within the next minutes: the time to start or join.
export const isNow = (o: Occurrence, early = 10) => Date.now() >= o.start - early * 60000 && Date.now() <= o.end;

// A teacher's sessions: their own, their classes', and meetings they were invited to.
export const useTeacherSessions = (uid?: string, classIds: string[] = []) => useTeacherSessionsState(uid, classIds).sessions;
/** The same, with whether every part has answered (one that can't be read counts as empty). */
export function useTeacherSessionsState(uid?: string, classIds: string[] = []) {
  const [parts, setParts] = useState<Record<string, Session[]>>({});
  const key = classIds.slice().sort().join(',');
  useEffect(() => {
    setParts({});
    if (!uid) return;
    const offs: Unsubscribe[] = [];
    const on = (name: string, q: ReturnType<typeof query>) =>
      offs.push(onSnapshot(q, (s) => setParts((p) => ({ ...p, [name]: s.docs.map((d) => ({ ...(d.data() as Omit<Session, 'id'>), id: d.id })) })), () => setParts((p) => ({ ...p, [name]: [] }))));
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
  const [list, setList] = useState<Session[]>([]);
  useEffect(() => {
    if (!classId) return;
    return onSnapshot(
      query(col, where('classId', '==', classId)),
      (s) => setList(s.docs.map((d) => ({ ...(d.data() as Omit<Session, 'id'>), id: d.id })).filter((x) => !x.cancelled)),
      () => setList([]),
    );
  }, [classId]);
  return list;
}

export const dayKey = (t: number) => new Date(t).toDateString();
export const timeText = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' });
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
