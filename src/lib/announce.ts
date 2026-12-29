import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, type Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { onItsWay } from './onItsWay';
import { isLive, type LiveState } from './live';
import { serverNow, useServerOffset } from './serverTime';

// Short announcements from the teacher. `to` is 'all' or a list of learnerIds.
// sendAt: when learners may see it (a scheduled announcement has a sendAt in the future). One sent now is kept
// with an earlier time than it was sent, see AT_ONCE; useAnnouncements gives back the time it was really sent.
// pinned: stays at the top of the class home screen until unpinned.
// inLesson: sent while teaching live, so it leaves learners' screens when that lesson ends (it stays in Announcements).
// deck: a reminder to learners who haven't started a flashcard set (its deck key) or other set work (`aboutItem`, lib/reminders.ts),
// so the teacher's view can say when it was sent.
export type AnnounceEmail = { subject: string; content: unknown; byUid: string; byName: string };
export type Announcement = { id: string; email?: AnnounceEmail; text: string; link?: string; to: 'all' | string[]; chime: boolean; at?: Timestamp; sendAt: number; pinned?: boolean; remindAt?: number; acks?: Record<string, number>; byName?: string; deck?: string; inLesson?: boolean };

const col = (classId: string) => collection(db, 'classes', classId, 'announcements');

export async function postAnnouncement(classId: string, a: Omit<Announcement, 'id' | 'at' | 'acks' | 'sendAt'> & { sendAt?: number }, late: (e: unknown) => void = () => {}) {
  const clean = JSON.parse(JSON.stringify(a));
  const r = doc(col(classId));
  await onItsWay(setDoc(r, { ...clean, sendAt: a.sendAt ?? serverNow() - AT_ONCE, acks: {}, at: serverTimestamp() }), late, Infinity);
  // Sent by email too: the mail job (scripts/mail.mjs) picks it up from the outbox.
  if (a.email) await onItsWay(addDoc(collection(db, 'outbox'), { kind: 'announce', classId, annId: r.id, sendAt: a.sendAt ?? serverNow(), state: 'waiting', at: serverNow() }), late, Infinity);
  return r;
}
export const pinAnnouncement = (classId: string, id: string, pinned: boolean) => updateDoc(doc(col(classId), id), { pinned });
export const cancelScheduled = (classId: string, id: string) => deleteDoc(doc(col(classId), id));
export const SKEW = 60000; // learners ask for announcements due up to a minute ago, so clock differences never block the query
// What learners are listening for was asked up to a minute ago, less SKEW. A message sent now is dated before that, so
// it reaches everyone who has the page open at once, also where a device's clock is two minutes slow.
const AT_ONCE = SKEW * 4;
const whenSent = (a: Omit<Announcement, 'id'>) => { const at = a.at?.toMillis?.() ?? 0; return (a.sendAt ?? 0) >= at ? a.sendAt : Math.min(at, serverNow()); };
export function acknowledge(classId: string, id: string, learnerId: string) {
  return updateDoc(doc(col(classId), id), { [`acks.${learnerId}`]: serverNow() });
}
// A reminder sent outside a lesson stays until it is read, also for a message that was sent in one.
export function remind(classId: string, id: string, inLesson = false) {
  return updateDoc(doc(col(classId), id), { remindAt: serverNow(), ...(inLesson ? {} : { inLesson: deleteField() }) });
}
/** A message sent in a live lesson is for that lesson only: not after it ends, nor in the next one. */
export const lessonOver = (a: Pick<Announcement, 'inLesson' | 'sendAt' | 'remindAt'>, live: LiveState | null | undefined) =>
  !!a.inLesson && !(isLive(live) && Math.max(a.sendAt, a.remindAt ?? 0) >= (live?.startedAt?.toMillis?.() ?? 0));
export function retract(classId: string, id: string) {
  return updateDoc(doc(col(classId), id), { to: [], remindAt: deleteField() });
}

// Teachers see everything (including scheduled ones). Learners only what is due; the query is renewed every minute.
export function useAnnouncements(classId: string, learner = false) {
  const [list, setList] = useState<Announcement[]>([]);
  const [tick, setTick] = useState(0);
  const offset = useServerOffset(); // a device whose clock is ahead would ask for messages not due yet, and be refused them all
  useEffect(() => {
    if (!learner) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 60000);
    return () => window.clearInterval(t);
  }, [learner]);
  useEffect(() => {
    if (!classId) return;
    const q = learner ? query(col(classId), where('sendAt', '<=', serverNow() - SKEW), orderBy('sendAt', 'desc')) : query(col(classId), orderBy('sendAt', 'desc'));
    return onSnapshot(q, (s) => setList(s.docs.map((d) => { const a = d.data({ serverTimestamps: 'estimate' }) as Omit<Announcement, 'id'>; return { ...a, id: d.id, sendAt: whenSent(a) }; }).sort((a, b) => b.sendAt - a.sendAt)), () => {});
  }, [classId, learner, tick, offset]);
  return list;
}

// A soft two-note chime made in the browser (no sound file needed). `soft`: one quiet note, for the last minute of a timer.
export function chime(soft = false) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    (soft ? [523] : [660, 880]).forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(soft ? 0.05 : 0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.65);
    });
    window.setTimeout(() => ctx.close(), 1500);
  } catch {
    /* sound not available */
  }
}
