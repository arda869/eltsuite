import { useEffect, useState } from 'react';
import { onValue, ref, set } from 'firebase/database';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, rtdb } from './firebase';

// How sounds and videos play while a lesson is live, set for each class:
//  self:     each learner plays them on their own device;
//  together: the teacher plays, and the sound plays on every learner's device at the same time;
//  teacher:  the teacher plays, and only the teacher's device makes a sound (in the classroom).
export type LiveAudioMode = 'self' | 'together' | 'teacher';
export const LIVE_AUDIO: { k: LiveAudioMode; label: string; about: string }[] = [
  { k: 'self', label: 'Each learner plays them', about: 'Learners press play on their own devices when they’re ready. Good for headphones and self-study during the lesson.' },
  { k: 'together', label: 'I play, every device plays', about: 'When you press play, every learner’s device plays the sound at the same moment. Good for online lessons.' },
  { k: 'teacher', label: 'I play, only my device plays', about: 'Only your device plays the sound, for the classroom speakers. Learners wait for you to press play.' },
];

type Ctx = { classId: string; mode: LiveAudioMode; live: boolean; teacher: boolean };
let ctx: Ctx = { classId: '', mode: 'self', live: false, teacher: false };
const subs = new Set<() => void>();
export type LivePlay = { k: 'phon'; accent: string; id: string; by?: string; at: number } | { k: 'media'; media: string; t: number; playing: boolean; at: number };

// Learners: false while the teacher plays the sounds.
export const learnerMayPlay = () => !(ctx.live && !ctx.teacher && ctx.mode !== 'self');
// The teacher: send what they play to every device.
/** quiet: also when the sound is not sent, so a learner’s device knows the moment without making a sound. */
export function broadcast(p: Omit<LivePlay, 'at'> & Record<string, unknown>, quiet = false) {
  if (!(ctx.live && ctx.teacher && ctx.classId && (ctx.mode === 'together' || quiet))) return;
  void set(ref(rtdb, `sessions/${ctx.classId}/play`), { ...p, ...(ctx.mode !== 'together' ? { quiet: true } : {}), at: Date.now() }).catch(() => {});
}

// The teacher plays it on their own device, for the class: where it is, on a learner’s device. It is counted from when the message came, so a
// device whose clock is wrong is right too.
type InClass = { media: string; t: number; playing: boolean; came: number };
let inClass: InClass | null = null;
const classTold = new Set<() => void>(), LATE = 10_000; // the teacher’s device says it every four seconds
const setInClass = (x: InClass | null) => { inClass = x; classTold.forEach((f) => f()); };
export const classMedia = () => inClass?.media ?? '';
export const onClassMedia = (f: () => void) => { classTold.add(f); return () => void classTold.delete(f); };
export const classNow = () => (inClass ? inClass.t + (inClass.playing ? Math.min(LATE, Date.now() - inClass.came) / 1000 : 0) : 0);
/** Told the time while it plays. */
export const onClassTime = (f: (t: number) => void) => { let frame = 0; const tick = () => { f(classNow()); frame = requestAnimationFrame(tick); }; tick(); return () => cancelAnimationFrame(frame); };

// Pages showing a lesson tell this module whether it is live, and who is looking.
export function useLiveAudioSetup(classId: string, live: boolean, teacher: boolean) {
  const [mode, setMode] = useState<LiveAudioMode>('self');
  useEffect(() => {
    if (!classId) return;
    return onSnapshot(doc(db, 'classes', classId), (s) => setMode((s.data()?.liveAudio as LiveAudioMode) ?? 'self'), () => {});
  }, [classId]);
  useEffect(() => {
    ctx = { classId, mode, live, teacher };
    subs.forEach((f) => f());
    return () => {
      ctx = { classId: '', mode: 'self', live: false, teacher: false };
      subs.forEach((f) => f());
    };
  }, [classId, mode, live, teacher]);
  // Learners in "together" mode: play what the teacher plays. In the others they are only told where it is.
  useEffect(() => {
    if (!classId || !live || teacher) return;
    const since = Date.now() - 1500;
    let first = true; // what the last lesson left there
    const off = onValue(ref(rtdb, `sessions/${classId}/play`), (s) => {
      const v = s.val() as (LivePlay & { quiet?: boolean }) | null;
      const left = first;
      first = false;
      if (v?.quiet) return void (!left && mode !== 'together' && v.k === 'media' && setInClass(v.playing || inClass?.media === v.media ? { media: v.media, t: v.t, playing: v.playing, came: Date.now() } : null));
      if (!v || v.at < since || mode !== 'together') return;
      window.dispatchEvent(new CustomEvent('ll:live-play', { detail: v }));
    });
    return () => { off(); if (inClass) setInClass(null); };
  }, [classId, live, teacher, mode]);
}

// Re-render when the live audio situation changes.
export function useLiveAudio() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((x) => x + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return { mayPlay: learnerMayPlay(), mode: ctx.mode, live: ctx.live, teacher: ctx.teacher };
}
