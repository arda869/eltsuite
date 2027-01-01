import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { callKey, chatOrganiser, isOn } from '../../functions/resource-hub/call-core.js';
import type { OpenCall } from './calls';
import type { Chat } from './chat';
import type { ClassDoc } from './classes';
import { canEdit } from './coteach';
import { db } from './firebase';
import { lessonSessionApi, sessionLessonPath } from './lessonSession';
import { isLive, liveRef, type LiveState } from './live';
import { SEAT } from './callSeat';
import type { Tile } from './callEngine';
import { useAuth } from './auth';

// What is being taught in a call, and who teaches in it. The organiser does; everybody else is a learner unless the
// organiser makes them a teacher for this call. The server keeps it (functions/resource-hub/call-lesson.js) and the rules
// hold it: this only shows it. In a class's own room there is no such record: its teachers teach, and its lessons are the class's.

export type OnNow = { classId: string; itemId: string; code: string; title: string; kind: string; by: string; byName: string; at: number };
type Kept = { at: number; organiser: string; teachers: Record<string, { name: string }>; on: OnNow | null };
export type CallTeaching = {
  way: 'class' | 'call' | ''; // '': nothing can be taught here (a group's room, a visitor in a class's call)
  lead: boolean; // this person may choose what is taught
  organiser: string;
  organising: boolean;
  teachers: Record<string, { name: string }>;
  on: OnNow | null;
  cls: ClassDoc | null;
};
const NONE: CallTeaching = { way: '', lead: false, organiser: '', organising: false, teachers: {}, on: null, cls: null };
export const callIds = (c: OpenCall) => ({ ...(c.chatId ? { chatId: c.chatId } : {}), ...(c.sessionId ? { sessionId: c.sessionId } : {}), ...(c.code ? { code: c.code } : {}) });

export function useCallTeaching(call: OpenCall | null): CallTeaching {
  const { user, profile } = useAuth();
  const uid = profile?.role === 'teacher' ? user?.uid ?? '' : '';
  const classId = call && !call.group ? call.classId ?? '' : '', chatId = classId ? '' : call?.chatId ?? '', sessionId = classId ? '' : call?.sessionId ?? '', code = classId ? '' : call?.code ?? '';
  const [cls, setCls] = useState<ClassDoc | null>(null), [live, setLive] = useState<LiveState | null>(null);
  const [from, setFrom] = useState<{ at: number; organiser: string } | null>(null);
  const [kept, setKept] = useState<Record<string, Kept | null>>({});
  useEffect(() => {
    setCls(null); setLive(null);
    if (!classId || !uid) return;
    const a = onSnapshot(doc(db, 'classes', classId), (s) => setCls(s.exists() ? ({ id: s.id, ...s.data() } as ClassDoc) : null), () => {});
    const b = onSnapshot(liveRef(classId), (s) => setLive((s.data() as LiveState | undefined) ?? null), () => {});
    return () => (a(), b());
  }, [classId, uid]);
  // Whose call it is, and since when, from the call itself.
  useEffect(() => {
    setFrom(null);
    if (!user || (!chatId && !sessionId)) {
      if (!code) return;
      return onSnapshot(doc(db, 'callLinks', code), (s) => { const l = s.data() as { at: number; by: string; chatId?: string; sessionId?: string } | undefined; setFrom(l && !l.chatId && !l.sessionId ? { at: l.at, organiser: l.by } : null); }, () => {});
    }
    if (chatId) return onSnapshot(doc(db, 'chats', chatId), (s) => { const c = s.data() as (Chat & { call?: { at: number; ended?: number | null } }) | undefined; setFrom(c?.call && isOn(c.call.at, c.call.ended) ? { at: c.call.at, organiser: chatOrganiser(c) } : null); }, () => {});
    return onSnapshot(doc(db, 'sessions', sessionId), (s) => { const m = s.data() as { owner: string; live?: { at: number } | null } | undefined; setFrom(m?.live && isOn(m.live.at, false) ? { at: m.live.at, organiser: m.owner } : null); }, () => {});
  }, [!!user, chatId, sessionId, code]);
  const ids = useMemo(() => [...new Set([user && chatId ? callKey({ chatId }) : '', user && !chatId && sessionId ? callKey({ sessionId }) : '', code ? callKey({ code }) : ''])].filter(Boolean), [!!user, chatId, sessionId, code]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = ids.join(' ');
  useEffect(() => {
    setKept({});
    const stops = list.split(' ').filter(Boolean).map((id) => onSnapshot(doc(db, 'callLessons', id), (s) => setKept((k) => ({ ...k, [id]: (s.data() as Kept | undefined) ?? null })), () => setKept((k) => ({ ...k, [id]: null }))));
    return () => stops.forEach((f) => f());
  }, [list]);
  return useMemo(() => {
    if (!call || call.group) return NONE;
    if (classId) {
      const on = isLive(live) && live ? { classId, itemId: live.itemId, code: '', title: '', kind: 'lesson', by: live.teacherUid ?? '', byName: live.teacherName, at: 0 } : null;
      return uid && canEdit(cls, uid) ? { ...NONE, way: 'class' as const, lead: true, cls, on } : NONE;
    }
    if (!ids.length) return NONE;
    // What was kept for an earlier call in the same place says nothing about this one.
    const mine = ids.map((id) => kept[id]).find((k) => k && isOn(k.at, false) && (!from || (k.at === from.at && k.organiser === from.organiser))) ?? null;
    const organiser = from?.organiser ?? mine?.organiser ?? '', teachers = mine?.teachers ?? {}, organising = !!uid && uid === organiser;
    return { way: 'call' as const, organiser, organising, teachers, on: mine?.on ?? null, lead: organising || (!!uid && !!teachers[uid]), cls: null };
  }, [call, classId, uid, cls, live, ids, kept, from]);
}

/** What somebody is in this call. Until something is on, a colleague is simply a colleague. */
export function partOf(t: CallTeaching, x: Pick<Tile, 'key' | 'role'>): string {
  if (t.way !== 'call') return x.role === 'teacher' ? 'Teacher' : x.role === 'learner' ? 'Learner' : 'Guest';
  if (x.key && x.key === t.organiser) return 'Organiser';
  if (x.key && t.teachers[x.key]) return 'Teacher';
  return t.on || x.role === 'learner' ? 'Learner' : x.role === 'teacher' ? 'Colleague' : 'Guest';
}
/** Only somebody signed in with a teacher account can teach. */
export const canMake = (t: CallTeaching, x: Pick<Tile, 'key' | 'role' | 'local'>) => t.organising && !x.local && x.role === 'teacher' && !!x.key && x.key !== t.organiser;
export const setCallTeacher = (call: OpenCall, uid: string, on: boolean) => lessonSessionApi<{ ended: boolean }>('teacher', { call: callIds(call), uid, on });

/** Opens what is on for somebody who teaches it. */
export const teachPath = (on: Pick<OnNow, 'classId' | 'itemId'>, start: boolean) => sessionLessonPath(on) + (start ? '?teach=1' : '');
const SEEN = 'll.callTaught';
export const sentTo = (classId?: string): string => { try { if (classId) sessionStorage.setItem(SEEN, classId); return sessionStorage.getItem(SEEN) ?? ''; } catch { return classId ?? ''; } };

/** This person's seat in the lesson, kept for the tab, so opening the page again is the same learner with the same answers. */
let taking: { classId: string; done: Promise<void> } | null = null;
export function takeSeat(on: OnNow, name: string) {
  // One seat each: asked twice, it is the same one.
  if (taking?.classId !== on.classId) { const mine = { classId: on.classId, done: sit(on, name).finally(() => { if (taking === mine) taking = null; }) }; taking = mine; }
  return taking.done;
}
async function sit(on: OnNow, name: string) {
  try { const was = JSON.parse(sessionStorage.getItem(SEAT) ?? 'null'); if (was?.classId === on.classId) return; } catch { /* a new seat */ }
  const join = (n: string) => lessonSessionApi<{ email: string; password: string; classId: string; itemId: string; name: string }>('join', { code: on.code, name: n });
  const seat = await join(name).catch((e) => (/name/i.test((e as Error).message) ? join('Learner') : Promise.reject(e)));
  sessionStorage.setItem(SEAT, JSON.stringify({ email: seat.email, password: seat.password, name: seat.name, classId: seat.classId, path: `/learn/${encodeURIComponent(seat.itemId)}`, guest: true, code: on.code }));
}
export const leaveSeat = () => { try { sessionStorage.removeItem(SEAT); } catch { /* nothing was kept */ } };
