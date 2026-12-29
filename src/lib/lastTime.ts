import type { Timestamp } from 'firebase/firestore';
import type { Item } from './classes';
import type { LiveState } from './live';

// The last lesson taught in a class, from the record of the live lesson. Only types here, so it is tested in Node.
type Taught = Pick<LiveState, 'itemId' | 'taskId' | 'teacherUid' | 'teacherName' | 'startedAt' | 'updatedAt'>;
export type LastTime = { item: Item; taskId: string; /** When it started. */ at: number; by: string };

const ms = (t?: Pick<Timestamp, 'toMillis'> | null) => t?.toMillis?.() ?? 0;
/** `on`: a lesson is being taught now. One opened for less than a minute wasn't taught. `me`: the teacher reading this. */
export function lastTime(live: Taught | null | undefined, on: boolean, items: Item[], me = ''): LastTime | null {
  const item = live && !on ? items.find((i) => i.id === live.itemId) : undefined;
  if (!live || !item) return null;
  const from = ms(live.startedAt), to = ms(live.updatedAt);
  if (!(from || to) || (from && to && to - from < 60_000)) return null;
  return { item, taskId: live.taskId ?? '', at: from || to, by: live.teacherUid && live.teacherUid !== me ? live.teacherName ?? '' : '' };
}

export type QuickNote = { id: string; itemId?: string; text?: string; at?: number | Pick<Timestamp, 'toMillis'> | null };
const noteAt = (n: QuickNote) => (typeof n.at === 'number' ? n.at : ms(n.at));
/** The notes the teacher wrote for themselves in that lesson, oldest first: not those from an earlier time it was taught. */
export const notesFrom = (notes: QuickNote[], last: Pick<LastTime, 'item' | 'at'>) =>
  notes.filter((n) => n.itemId === last.item.id && !!n.text?.trim() && noteAt(n) >= last.at).sort((a, b) => noteAt(a) - noteAt(b)).map((n) => ({ id: n.id, text: n.text!.trim() }));
