import type { Timestamp } from 'firebase/firestore';
import { serverNow } from './serverTime';

// A right answer was changed after learners had answered. Until the server has marked their work again
// (functions/learning/remark.js) the saved scores are old ones, so no screen shows them as the result.

/** On the lesson (`remarking`), for each task whose work is being marked again: put there in the same write as the right
 *  answers by Accept this answer, or by the server when a lesson was edited, and taken away by the server when it is done. */
export type Remarking = Record<string, { at?: Timestamp | null; asked?: boolean }>;
/** One left behind for this long will not be finished now: the saved scores show again. */
const LEFT_MS = 10 * 60_000;
export const MARKING_AGAIN = 'Marking again…';
/** `taskId`: only that task of the lesson. */
export const markingAgain = (item: { remarking?: Remarking } | null | undefined, taskId?: string): boolean =>
  Object.entries(item?.remarking ?? {}).some(([id, x]) => (!taskId || id === taskId) && serverNow() - (x.at?.toMillis?.() ?? serverNow()) < LEFT_MS);
