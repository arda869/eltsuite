import { useEffect, useRef } from 'react';
import type { Task } from '../lib/tasks';
import { wanted } from './live';
import { tasksToRead } from './reading';

const first = new Set<string>();
/** Learns how this teacher writes from a lesson of their own that they open: its titles and instructions, and the lines
 *  in its tasks that ask for something. Once per visit, when nothing else is going on. Their other recent lessons are
 *  read by own.ts. */
export function useOwnTasks(uid: string, lesson: string, tasks: Pick<Task, 'title' | 'instructions' | 'content' | 'fromHub'>[], level: string | undefined, names: string[]) {
  const now = useRef({ tasks, names }); now.current = { tasks, names };
  const there = tasks.length > 0;
  useEffect(() => {
    if (!there || !lesson || !wanted(uid) || first.has(uid + lesson)) return;
    const timer = window.setTimeout(() => {
      const go = () => void import('./brain').then((m) => m.brainOf(uid)).then((b) => {
        first.add(uid + lesson);
        b.names(now.current.names);
        b.read(tasksToRead(now.current.tasks, level));
      }).catch(() => {});
      if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 5000 }); else go();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [uid, lesson, there, level]);
}
