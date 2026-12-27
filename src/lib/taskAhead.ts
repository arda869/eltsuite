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
  const { orders: [order], others } = placesFor(mains, before, 1);
  return { order, others };
}
/** The same for `n` of them, one after another. */
export function placesFor(mains: Task[], before: string | null, n: number): { orders: number[]; others: Record<string, number> } {
  const at = before ? mains.findIndex((t) => t.id === before) : -1, each = Array.from({ length: n }, (_, i) => i);
  if (at < 0) { const from = mains.length ? Math.max(...mains.map((t) => t.order)) + 1 : 0; return { orders: each.map((i) => from + i), others: {} }; }
  const next = mains[at].order, prev = at ? mains[at - 1].order : next - 1, orders = each.map((i) => prev + ((next - prev) * (i + 1)) / (n + 1));
  if ([prev, ...orders, next].every((o, i, l) => !i || l[i - 1] < o)) return { orders, others: {} };
  return { orders: each.map((i) => at + i), others: Object.fromEntries(mains.map((t, i) => [t.id, i < at ? i : i + n])) };
}

/** The first of its versions, or itself: the row that is chosen and moved. */
export const mainOf = (tasks: Task[], t: Task): Task => (t.family && t.family !== t.id && tasks.find((m) => m.id === t.family)) || t;
/** Tasks and headings dropped at `to` (a place in `tasks`), together and in the order they were in, each task with its
 *  versions and never between another task's. Gives the new place of every one whose place changes. */
export function placesAfterMove(tasks: Task[], ids: string[], to: number): Record<string, number> {
  const mine = (t: Task) => ids.includes(mainOf(tasks, t).id), rest = tasks.filter((t) => !mine(t));
  let at = tasks.slice(0, to).filter((t) => !mine(t)).length;
  while (at > 0 && at < rest.length && mainOf(tasks, rest[at]) !== rest[at]) at++;
  const list = [...rest.slice(0, at), ...tasks.filter(mine), ...rest.slice(at)], mains = list.filter((t) => mainOf(tasks, t) === t);
  return Object.fromEntries(list.map((t) => [t.id, mains.indexOf(mainOf(tasks, t))] as const).filter(([id, order]) => tasks.find((t) => t.id === id)!.order !== order));
}

/** One task's share of a change: written together, never in two halves. `size` in characters. */
export type Share = { writes: number; size?: number };
/** Firestore takes 500 writes and about 10 MB at once. Nearly every change fits in one; a very large one goes in several. */
export function inTurns<S extends Share>(shares: S[], most = 450, biggest = 8_000_000): S[][] {
  const out: S[][] = [];
  let writes = 0, size = 0;
  for (const s of shares) {
    if (!out.length || writes + s.writes > most || size + (s.size ?? 0) > biggest) { out.push([]); writes = size = 0; }
    out[out.length - 1].push(s);
    writes += s.writes;
    size += s.size ?? 0;
  }
  return out;
}
