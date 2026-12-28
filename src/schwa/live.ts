import type { Pose } from './engine.js';

// The Schwa that woke in the bar because the pointer rests on it (wave.ts). Small, so that asleep nothing more is loaded.
type Live = { pose: () => Pose; end: () => void };
let live: Live | null = null;
export const setLive = (l: Live | null) => { live = l; };
export const endLive = () => { live?.end(); live = null; };
let last: Pose | undefined, at = 0;
/** How it stands at this moment, for the one in the window or beside a tip to go on from. The one in the bar goes. */
export function takePose(): Pose | undefined {
  if (live) { last = live.pose(); at = performance.now(); endLive(); }
  return performance.now() - at < 60 ? last : undefined; // React may ask twice
}
