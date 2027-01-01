import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useAuth } from './auth';
import { app, db } from './firebase';

// Blocking, reporting, and why a message wasn't taken. Our server does all of it (functions/safety) and the rules keep
// it: these pages only ask, and show what this person may know. Somebody who was blocked is never told.

const call = <I, O>(job: string) => async (data: I) => (await httpsCallable<I, O>(getFunctions(app, 'us-central1'), job)(data)).data;

// ------------------------------------------------------------------ blocking
export type Blocked = Record<string, { name: string; at: number }>;
const NOBODY: Blocked = {};
/** One listener for each person, however many parts of the page look at their list. */
const lists = new Map<string, { now: Blocked; hear: Set<(b: Blocked) => void>; off: () => void }>();
export function useBlocked(me?: string): Blocked {
  const [now, setNow] = useState<Blocked>(() => (me && lists.get(me)?.now) || NOBODY);
  useEffect(() => {
    if (!me) return setNow(NOBODY);
    let l = lists.get(me);
    if (!l) {
      const made = { now: NOBODY, hear: new Set<(b: Blocked) => void>(), off: () => {} };
      lists.set(me, (l = made));
      made.off = onSnapshot(collection(db, 'blocks', me, 'people'), (s) => {
        made.now = s.empty ? NOBODY : Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Blocked[string]]));
        made.hear.forEach((f) => f(made.now));
      }, () => {});
    }
    const mine = l;
    mine.hear.add(setNow);
    setNow(mine.now);
    return () => { mine.hear.delete(setNow); if (!mine.hear.size) { mine.off(); lists.delete(me); } };
  }, [me]);
  return now;
}
/** The key a person has in chats: a learner's learner id, a teacher's account. */
export function useMyKey() {
  const { user, profile } = useAuth();
  return profile?.role === 'learner' ? profile.learnerId : user?.uid;
}
export const setBlocked = call<{ key: string; name?: string; on: boolean }, { blocked: boolean }>('blockPerson');
export const HIDDEN_LINE = 'A message from someone you blocked';

// ------------------------------------------------------------------ reporting
export type Reason = 'unkind' | 'rude' | 'private' | 'meet' | 'worried' | 'other';
export type ReportOf =
  | { kind: 'message'; chatId: string; msgId: string }
  | { kind: 'post'; classId: string; threadId: string; postId?: string }
  | { kind: 'board'; classId: string; boardId: string; postId: string }
  | { kind: 'person' | 'call'; key: string; chatId?: string; classId?: string; name?: string; at?: number };
export const sendReport = call<ReportOf & { reason: Reason; note: string }, { sent: true; to: string }>('sendReport');
export const whoReads = (r: ReportOf) => call<ReportOf & { who: true }, { to: string; /** Their class is known to be for children. */ young?: boolean; /** Its learners are known to be adults. */ adults?: boolean }>('sendReport')({ ...r, who: true });

/** A short notice: how this person's own report ended, or that somebody in their class sent one. */
export type News = { id: string; to: string; at: number } & ({ kind: 'result'; result: 'down' | 'stopped' | 'none'; what: ReportOf['kind'] } | { kind: 'class'; className: string; school: string } | { kind: 'left'; school: string } | { kind: 'cover'; what: 'set' | 'changed' | 'ended'; you: boolean; className: string; name: string; first: string; last: string; class: string });
export function useReportNews(me?: string) {
  const [list, setList] = useState<News[]>([]);
  useEffect(() => {
    setList([]);
    if (!me) return;
    return onSnapshot(query(collection(db, 'reportNews'), where('to', '==', me)), (s) => setList(s.docs.map((d) => ({ ...(d.data() as Omit<News, 'id'>), id: d.id }) as News).sort((a, b) => b.at - a.at)), () => {});
  }, [me]);
  return list;
}
export const newsRead = (id: string) => deleteDoc(doc(db, 'reportNews', id));

// ------------------------------------------------------------------ messages that weren't taken
/** Until when this person can't write, after a report; 0 when they can. */
export function useMyStop(me?: string) {
  const [until, setUntil] = useState(0), [, tick] = useState(0);
  useEffect(() => {
    setUntil(0);
    if (!me) return;
    return onSnapshot(doc(db, 'writingStops', me), (s) => setUntil(Number(s.data()?.until ?? 0)), () => {});
  }, [me]);
  useEffect(() => {
    const left = until - Date.now();
    if (left <= 0) return;
    const t = window.setTimeout(() => tick((n) => n + 1), Math.min(left + 500, 2 ** 31 - 1));
    return () => window.clearTimeout(t);
  }, [until]);
  return until > Date.now() ? until : 0;
}
export const stopLine = (until: number) => `You can’t write to people until ${new Date(until).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}. If you think this is a mistake, talk to your teacher or your school.`;
export const WORDS_LINE = 'This message has words we don’t allow. Change the message and send it again.';
/** What to say when the rules refused some words; null when it was something else (no connection, for one). */
export async function whyRefused(e: unknown, text: string, name = ''): Promise<string | null> {
  if (!/permission-denied/.test(String((e as { code?: string })?.code ?? ''))) return null;
  try {
    const r = await call<{ text: string }, { why: 'stopped' | 'words' | 'other'; until?: number }>('whyNotSent')({ text });
    return r.why === 'words' ? WORDS_LINE : r.why === 'stopped' ? stopLine(r.until!) : name ? `You can’t write to ${name} just now. Your message is still here.` : null;
  } catch { return null; }
}
