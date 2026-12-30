// Saying “I'm here”, apart from reading who is (presence.ts): it needs to know about the call open in this tab, and a
// task that only asks who is here must not bring the calls with it.
import { useEffect, useRef } from 'react';
import { doc, getDoc, increment, serverTimestamp, setDoc } from 'firebase/firestore';
import { useOpenCall } from './calls';
import { localDay } from './days';
import { db } from './firebase';
import { serverNow } from './serverTime';

const SAME_LESSON = 12 * 3600e3;
// Learners send a heartbeat every 30 seconds while the app is open.
export function usePresenceBeat(classId: string, uid: string | undefined, info: { name: string; learnerId: string; itemId: string; taskId: string; avatar?: string; live?: boolean; /** Recordings that are ready (soundReady.tsx). */ sound?: string }) {
  const { name, learnerId, itemId, taskId, avatar = '', live = false, sound = '' } = info, ready = useRef(sound), said = useRef('');
  ready.current = sound;
  // In the class's video room: the teacher's timetable says who is waiting there.
  const video = useOpenCall()?.classId === classId;
  const lastFirst = useRef<Record<string, number>>({});
  useEffect(() => {
    if (!classId || !uid) return;
    const ref = doc(db, 'classes', classId, 'presence', uid);
    const beat = async () => {
      if (document.visibilityState === 'hidden') return;
      setDoc(ref, { name, learnerId, itemId, taskId, avatar, at: serverTimestamp(), ...(video ? { video: true } : {}), ...((said.current = ready.current) ? { sound: ready.current } : {}) }).catch(() => {});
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
  // Only when it changes, and after a moment: moving to a task says it once.
  useEffect(() => {
    if (!classId || !uid || !learnerId) return;
    const t = window.setTimeout(() => { if (ready.current !== said.current && document.visibilityState !== 'hidden') void setDoc(doc(db, 'classes', classId, 'presence', uid), { sound: (said.current = ready.current) }, { merge: true }).catch(() => {}); }, 700);
    return () => window.clearTimeout(t);
  }, [classId, uid, learnerId, sound]);
}
