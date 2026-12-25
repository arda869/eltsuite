import { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { isLive, liveRef, setLive, type LiveState } from '../lib/live';
import { watchServerTime } from '../lib/serverTime';

/** When the timer last started (the server's clock, null while it stands still), and the seconds it had run before that. */
export type TimerRun = { startedAt: number | null; banked: number };

/** The whole class's timer in a lesson taught live: the teacher's Start, Pause and Reset go to every learner's
 *  screen. Outside a live lesson there is nothing to share, and each screen keeps its own time. */
export function useClassTimer(classId: string, id: string, teacher: boolean): { run?: TimerRun; onRun?: (timer: TimerRun) => void } {
  const [live, setState] = useState<LiveState | null>(null);
  useEffect(() => {
    if (!classId || !id) return;
    watchServerTime();
    return onSnapshot(liveRef(classId), s => setState((s.data() as LiveState | undefined) ?? null), () => setState(null));
  }, [classId, id]);
  const on = isLive(live), run = on && live?.taskTimer?.id === id ? live.taskTimer : undefined;
  return { run, onRun: teacher && on ? timer => void setLive(classId, { taskTimer: { id, ...timer } }).catch(() => {}) : undefined };
}
