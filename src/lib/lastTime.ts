import type { Timestamp } from 'firebase/firestore';
import type { Item } from './classes';
import type { LiveState } from './live';

// The last lesson taught in a class, from the record of the live lesson. Only types here, so it is tested in Node.
type Time = Pick<LiveState, 'itemId' | 'taskId' | 'teacherUid' | 'teacherName' | 'startedAt' | 'updatedAt'>;
type Taught = Time & Pick<LiveState, 'before'>;
export type LastTime = { item: Item; taskId: string; /** When it started. */ at: number; by: string };

const ms = (t?: Pick<Timestamp, 'toMillis'> | null) => t?.toMillis?.() ?? 0;
/** One opened for less than a minute wasn't taught. */
const wasTaught = (x: Time) => { const from = ms(x.startedAt), to = ms(x.updatedAt); return !!(from || to) && !(from && to && to - from < 60_000); };
/** What a lesson that starts keeps of the one before it, so that one started by mistake never takes its place. */
export function keptBefore(live: Taught | null | undefined): LiveState['before'] {
  if (!live?.itemId || !wasTaught(live)) return live?.before ?? null;
  const { itemId, taskId = '', teacherUid = '', teacherName = '', startedAt = null, updatedAt = null } = live;
  return { itemId, taskId, teacherUid, teacherName, startedAt, updatedAt };
}
/** `on`: a lesson is being taught now. `me`: the teacher reading this. */
export function lastTime(live: Taught | null | undefined, on: boolean, items: Item[], me = ''): LastTime | null {
  const last = on ? null : keptBefore(live), item = last && items.find((i) => i.id === last.itemId);
  if (!last || !item) return null;
  return { item, taskId: last.taskId, at: ms(last.startedAt) || ms(last.updatedAt), by: last.teacherUid && last.teacherUid !== me ? last.teacherName : '' };
}

export type QuickNote = { id: string; itemId?: string; text?: string; at?: number | Pick<Timestamp, 'toMillis'> | null };
const noteAt = (n: QuickNote) => (typeof n.at === 'number' ? n.at : ms(n.at));
/** The notes the teacher wrote for themselves in that lesson, oldest first: not those from an earlier time it was taught. */
export const notesFrom = (notes: QuickNote[], last: Pick<LastTime, 'item' | 'at'>) =>
  notes.filter((n) => n.itemId === last.item.id && !!n.text?.trim() && noteAt(n) >= last.at).sort((a, b) => noteAt(a) - noteAt(b)).map((n) => ({ id: n.id, text: n.text!.trim() }));
