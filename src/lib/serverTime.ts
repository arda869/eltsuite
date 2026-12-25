import { useSyncExternalStore } from 'react';
import { onValue, ref } from 'firebase/database';
import { rtdb } from './firebase';

/** How far this device's clock is from the server's, so an exam's time, a lesson being live and a shared timer are
 *  the same for everybody, also on a device whose clock is wrong. It is known a moment after the connection. */
let offset = 0, watching = false;
const told = new Set<() => void>();
const learn = (v: number) => {
  if (!Number.isFinite(v)) return;
  const moved = Math.abs(v - offset) > 1000;
  offset = v;
  if (moved) told.forEach((f) => f());
};
export function watchServerTime() {
  if (watching) return;
  watching = true;
  try {
    onValue(ref(rtdb, '.info/serverTimeOffset'), (s) => {
      learn(Number(s.val()));
    });
  } catch { /* the device's own clock is used */ }
}
/** What the server's clock said just now, from an answer of its own. */
export const heardServerTime = (at: unknown) => { if (typeof at === 'number') learn(at - Date.now()); };
export const serverNow = () => Date.now() + offset;
/** Shows the page again when the difference becomes known. */
export const useServerOffset = () => useSyncExternalStore((f) => { watchServerTime(); told.add(f); return () => void told.delete(f); }, () => (Math.abs(offset) > 1000 ? offset : 0), () => 0);
