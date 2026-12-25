// Peer feedback goes to the classmate a moment after the last word. Until it has gone it is kept on this device,
// so closing the page in that moment loses nothing: it goes when the learner is next here.
import type { SentFeedback } from './feedback';

type Kept = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
export type Waiting = { classId: string; f: SentFeedback };
const PRE = 'peerfb:';
const keyOf = ({ classId, f }: Waiting) => `${PRE}${f.fromUid}:${classId}:${f.taskId}:${f.blockId}`;

export function keepWaiting(box: Kept, w: Waiting) {
  try { box.setItem(keyOf(w), JSON.stringify(w)); } catch { /* no room or no storage: it still goes in a moment */ }
}
/** What this learner wrote and the classmate doesn't have yet. */
export function waitingFor(box: Kept, uid: string): Waiting[] {
  const out: Waiting[] = [];
  try {
    for (let i = 0; i < box.length; i++) {
      const k = box.key(i);
      if (k?.startsWith(`${PRE}${uid}:`)) out.push(JSON.parse(box.getItem(k) ?? '') as Waiting);
    }
  } catch { /* what can't be read isn't sent */ }
  return out;
}
/** Sends one and forgets it, unless more was written while it was on its way. */
export async function deliver(box: Kept, w: Waiting, send: (classId: string, f: SentFeedback) => Promise<unknown>) {
  await send(w.classId, w.f);
  try { if (box.getItem(keyOf(w)) === JSON.stringify(w)) box.removeItem(keyOf(w)); } catch { /* nothing kept */ }
}
