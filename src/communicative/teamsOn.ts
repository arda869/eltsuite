import { useEffect, useSyncExternalStore } from 'react';

// Whether the task on the teacher's screen is played in teams now. Who works together (its Interaction) then does nothing,
// so the lesson's bar leaves that menu out until teams are off. A task with another activity still for learners keeps it.
const on = new Map<symbol, { taskId: string; teams: boolean }>();
const subs = new Set<() => void>();
const say = () => subs.forEach((f) => f());

export function useSayTeams(taskId: string | undefined, teams: boolean, live: boolean) {
  useEffect(() => {
    if (!taskId || !live) return;
    const id = Symbol('activity'); on.set(id, { taskId, teams }); say();
    return () => { on.delete(id); say(); };
  }, [taskId, teams, live]);
}
export const useInTeams = (taskId: string | undefined) => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => {
  const all = [...on.values()].filter((x) => x.taskId === taskId);
  return all.length > 0 && all.every((x) => x.teams);
}, () => false);
