import { useEffect, useState } from 'react';
import { collection, doc, getCountFromServer, getDoc, getDocs, increment, limit, onSnapshot, query, serverTimestamp, setDoc, Timestamp, where, type QuerySnapshot } from 'firebase/firestore';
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

const ONLINE = 75000;
export const isOnline = (p: Presence) => { const now = serverNow(); return now - (p.at?.toMillis?.() ?? now) < ONLINE; };

// How many are in a lesson now, for a learner's screen, and some of them if it shows faces. It asks every few seconds:
// with everyone listening to everyone, a class of 200 would read 200 people 200 times over, twice a minute.
export function useSomeHere(classId: string, itemId: string, faces = 0) {
  const [found, setFound] = useState<{ n: number; some: Presence[] }>({ n: 0, some: [] });
  useEffect(() => {
    setFound({ n: 0, some: [] });
    if (!classId || !itemId) return;
    let on = true, times = 0, timer = 0;
    const look = async () => {
      if (document.visibilityState === 'visible') {
        const here = query(collection(db, 'classes', classId, 'presence'), where('itemId', '==', itemId), where('at', '>', Timestamp.fromMillis(serverNow() - ONLINE)));
        // A small class is read whole, so its number is there already.
        await (async () => {
          const some = faces ? (await getDocs(query(here, limit(faces)))).docs.map((d) => ({ id: d.id, ...d.data() }) as Presence) : [];
          const n = faces && some.length < faces ? some.length : (await getCountFromServer(here)).data().count;
          if (on) setFound({ n, some });
        })().catch(() => {});
      }
      if (on) timer = window.setTimeout(() => void look(), times++ < 2 ? 3000 : 15000);
    };
    void look();
    return () => { on = false; window.clearTimeout(timer); };
  }, [classId, itemId, faces]);
  return found;
}

export function usePresence(classId: string, enabled = true) {
  const [list, setList] = useState<Presence[]>([]);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!classId || !enabled) return;
    // A large class sends news of somebody several times a second. The first is shown at once, the rest twice a second.
    let last: QuerySnapshot | null = null, timer = 0, shown = 0;
    const show = () => { timer = 0; shown = Date.now(); if (last) setList(last.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Presence, 'id'>) }))); };
    const u = onSnapshot(collection(db, 'classes', classId, 'presence'), (s) => { last = s; if (!timer) timer = window.setTimeout(show, Math.max(0, shown + 500 - Date.now())); }, () => {});
    const t = window.setInterval(() => tick((x) => x + 1), 20000);
    return () => (u(), window.clearInterval(t), window.clearTimeout(timer));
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
