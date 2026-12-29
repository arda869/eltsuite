import { useEffect, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebase';

// A teacher's week of ELT Suite video, counted on our server (functions/calls/use-core.js). Nothing is enforced.
/** Hours of teaching: `used` counts against the week (group lessons), `oneToOne` has no limit. */
export type VideoWeek = { used: number; oneToOne: number; calls: number; next: number };
export const askVideoWeek = async (uid?: string) => (await httpsCallable<{ uid?: string }, VideoWeek>(getFunctions(app, 'us-central1'), 'teacherVideoUse')(uid ? { uid } : {})).data;

// The signed-in teacher's own, kept for five minutes, so the account menu opens with the last figure in it.
let kept: { uid: string; at: number; week: VideoWeek } | null = null;
export function useMyVideoWeek(uid: string | undefined, on: boolean) {
  const [week, setWeek] = useState<VideoWeek | null>(null);
  useEffect(() => {
    if (!uid || !on || (kept?.uid === uid && Date.now() - kept.at < 300_000)) return;
    let here = true;
    void askVideoWeek().then((w) => { kept = { uid, at: Date.now(), week: w }; if (here) setWeek(w); }, () => {});
    return () => { here = false; };
  }, [uid, on]);
  const last = kept && kept.uid === uid && kept.week.next > Date.now() ? kept.week : null;
  return week && week.next > Date.now() ? week : last;
}
