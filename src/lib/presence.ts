import { useEffect, useState } from 'react';
import { collection, doc, getDoc, increment, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { useRef } from 'react';
import { localDay } from './days';
import { db } from './firebase';
import { serverNow } from './serverTime';
import { useOpenCall } from './calls';

export type Presence = { id: string; name: string; learnerId: string; itemId: string; taskId: string; avatar?: string; at?: Timestamp; video?: boolean };

const SAME_LESSON = 12 * 3600e3;
// Learners send a heartbeat every 30 seconds while the app is open.
export function usePresenceBeat(classId: string, uid: string | undefined, info: { name: string; learnerId: string; itemId: string; taskId: string; avatar?: string; live?: boolean }) {
  const { name, learnerId, itemId, taskId, avatar = '', live = false } = info;
  // In the class's video room: the teacher's timetable says who is waiting there.
  const video = useOpenCall()?.classId === classId;
  const lastFirst = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!classId || !uid) return;
    const ref = doc(db, 'classes', classId, 'presence', uid);
    const beat = async () => {
      if (document.visibilityState === 'hidden') return;
      setDoc(ref, { name, learnerId, itemId, taskId, avatar, at: serverTimestamp(), ...(video ? { video: true } : {}) }).catch(() => {});
      // Attendance: while in a lesson, add the half minute since the last beat.
      if (!itemId || !learnerId || !live) return;
      const mine = doc(db, 'classes', classId, 'attendance', `${itemId}_${uid}`), now = serverNow();
      // When they came is kept when the page is opened again in the same lesson, also when that is after midnight.
      if (!lastFirst.current[itemId]) {
        lastFirst.current[itemId] = now;
        const was = Number((await getDoc(mine).catch(() => null))?.data()?.firstAt);
        if (was < now && now - was < SAME_LESSON) lastFirst.current[itemId] = was;
      }
      const firstAt = lastFirst.current[itemId];
      setDoc(mine, { itemId, learnerId, uid, name, day: localDay(firstAt), firstAt, lastAt: now, minutes: increment(0.5) }, { merge: true }).catch(() => {});
    };
    void beat();
    const t = window.setInterval(() => void beat(), 30000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [classId, uid, name, learnerId, itemId, taskId, avatar, live, video]);
}

export const isOnline = (p: Presence) => { const now = serverNow(); return now - (p.at?.toMillis?.() ?? now) < 75000; };

export function usePresence(classId: string, enabled = true) {
  const [list, setList] = useState<Presence[]>([]);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!classId || !enabled) return;
    const u = onSnapshot(collection(db, 'classes', classId, 'presence'), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Presence, 'id'>) }))), () => {});
    const t = window.setInterval(() => tick((x) => x + 1), 20000);
    return () => (u(), window.clearInterval(t));
  }, [classId, enabled]);
  return list;
}

// Who is in these classes' video rooms now, by class: learners waiting for their teacher.
export function useInVideo(classIds: string[]) {
  const [map, setMap] = useState<Record<string, Presence[]>>({});
  const [, tick] = useState(0);
  const key = [...classIds].sort().join(',');
  useEffect(() => {
    setMap({});
    if (!key) return;
    const offs = key.split(',').map((c) => onSnapshot(collection(db, 'classes', c, 'presence'), (s) => setMap((m) => ({ ...m, [c]: s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Presence, 'id'>) })) })), () => {}));
    const t = window.setInterval(() => tick((x) => x + 1), 20000);
    return () => (offs.forEach((o) => o()), window.clearInterval(t));
  }, [key]);
  return Object.fromEntries(Object.entries(map).map(([c, list]) => [c, list.filter((p) => p.video && isOnline(p))]));
}
