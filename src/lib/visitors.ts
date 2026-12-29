import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { JSONContent } from '@tiptap/react';
import { app, db } from './firebase';
import { serverNow } from './serverTime';

// People from outside in a class's video. The teacher opens a link for a session (sessionInvites/{session id}, written by
// the server only); whoever has it types a name and waits (visitorPasses); a teacher of the class lets them in.
// The server decides all of it: functions/learning/visitors-core.js and functions/notifications/session-invitations-logic.js.

const call = <A, R>(name: string) => (data: A) => httpsCallable<A, R>(getFunctions(app, 'us-central1'), name)(data).then((r) => r.data);

export type SessionInvites = { open: boolean; code: string | null; guests: { email: string }[]; told?: { email: string; at?: number }[] };
/** Who can join a session's video and who is invited to it; null while it is read, and none when there is nothing. */
export function useSessionInvites(id?: string): SessionInvites | null {
  const [found, setFound] = useState<{ id?: string; v: SessionInvites } | null>(null);
  useEffect(() => {
    if (!id) return;
    const none = { open: false, code: null, guests: [] };
    return onSnapshot(doc(db, 'sessionInvites', id), (s) => { const d = s.data(); setFound({ id, v: d ? { open: !!d.open, code: (d.code as string) ?? null, guests: d.guests ?? [], told: d.told ?? [] } : none }); }, () => setFound({ id, v: none }));
  }, [id]);
  return !id ? { open: false, code: null, guests: [] } : found?.id === id ? found.v : null;
}
export type Saved = { open?: boolean; code?: string | null; sent: number; waiting: number; why?: 'limit' | 'verify' | 'account' | 'person' | 'link'; refused?: string[] };
/** Saves who can join and who is invited, and sends their emails. For a meeting, only its id: its guests are on the session. */
export const saveInvites = call<{ id: string; open?: boolean; guests?: string[]; code?: string | null }, Saved>('sessionInvitations');
/** A link's code, to copy before the session is saved. It opens nothing until then. */
export const reserveCode = () => call<{ do: 'code' }, { code: string }>('sessionInvitations')({ do: 'code' }).then((r) => r.code);
/** What to tell the teacher when an invitation didn't go. */
export const notSent = (r: Saved) =>
  r.refused?.length ? `You can’t email ${r.refused.join(' or ')} from ELT Suite. Everything else is saved.`
    : r.why === 'verify' ? 'It’s saved, but we can’t send the invitations yet. Confirm your email address first: sign out, then sign in with Google or an email link.'
      : r.why === 'limit' ? 'It’s saved. You’ve reached today’s limit for invitations, so we’ll send the others tomorrow.' : '';

// ------------------------------------------------------------------ the teacher's side of the door

export type Visitor = { id: string; name: string; state: 'waiting' | 'in' | 'no' | 'out' | 'left'; at: number; seenAt: number; sessionId: string };
export const SEEN = 75000;
/** Everyone who came to this class's video with a link and is still there. */
export function useVisitors(classId?: string, on = true): Visitor[] {
  const [list, setList] = useState<Visitor[]>([]);
  const [, tick] = useState(0);
  useEffect(() => {
    setList([]);
    if (!classId || !on) return;
    const off = onSnapshot(query(collection(db, 'visitorPasses'), where('classId', '==', classId)), (s) => setList(s.docs.map((d) => ({ ...(d.data() as Omit<Visitor, 'id'>), id: d.id }))), () => setList([]));
    const t = window.setInterval(() => tick((n) => n + 1), 10000);
    return () => (off(), window.clearInterval(t));
  }, [classId, on]);
  return list.filter((v) => (v.state === 'waiting' || v.state === 'in') && serverNow() - v.seenAt < SEEN).sort((a, b) => a.at - b.at);
}
export const answerVisitor = call<{ id: string; to: 'in' | 'no' | 'out' }, { state: string }>('answerVisitor');

// ------------------------------------------------------------------ the visitor's side

export type DoorInfo = { title: string; teacher: string; start: number | null; mins: number; tz: string; on: boolean; here: number; notes: JSONContent | null };
export type Door = { open: boolean; over?: boolean; info?: DoorInfo; yours?: 'learner' | 'teacher'; classId?: string; id?: string; key?: string; state?: Visitor['state']; url?: string; recording?: boolean };
export const visitorDoor = call<{ do: 'look' | 'come' | 'state' | 'leave'; code: string; name?: string; id?: string; key?: string }, Door>('visitorDoor');
/** A class's link has a code in four parts; a call's has none. */
export const isVisitorCode = (code: string) => /^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/.test(code);
export const VISIT = 'visit:'; // before a visitor's id, as their key in the call
