import type { Task } from './tasks';

// A lesson's tasks as the teacher has just made them, before it is kept (useAhead in ahead.ts): one added, copied, moved,
// hidden or deleted shows at once, and goes back if it can't be kept.
export type TaskStep = { id: number; add?: Task[]; gone?: string[]; change?: Record<string, Partial<Task>> };
/** Shows a step at once and keeps it behind. `now`: one write that reads nothing first (useAhead). */
export type Keep = (step: Omit<TaskStep, 'id'>, work: () => Promise<unknown>, now?: boolean) => Promise<void>;

export function tasksAhead(list: Task[], steps: TaskStep[]): Task[] {
  if (!steps.length) return list;
  for (const s of steps) {
    if (s.gone) list = list.filter((t) => !s.gone!.includes(t.id));
    if (s.add) list = [...list, ...s.add.filter((a) => !list.some((t) => t.id === a.id))];
    if (s.change) list = list.map((t) => (s.change![t.id] ? { ...t, ...s.change![t.id] } : t));
  }
  return [...list].sort((a, b) => a.order - b.order);
}

/** Where a task goes to stand before `before` (null: at the end). Between two whole numbers there is always room, so the
 *  others keep theirs; only a list with two in the same place is numbered again (`others`). `mains`: without versions. */
export function placeFor(mains: Task[], before: string | null): { order: number; others: Record<string, number> } {
  const at = before ? mains.findIndex((t) => t.id === before) : -1;
  if (at < 0) return { order: mains.length ? Math.max(...mains.map((t) => t.order)) + 1 : 0, others: {} };
  const next = mains[at].order, prev = at ? mains[at - 1].order : next - 1, order = (prev + next) / 2;
  if (prev < order && order < next) return { order, others: {} };
  return { order: at, others: Object.fromEntries(mains.map((t, i) => [t.id, i < at ? i : i + 1])) };
}
