import { onValue, ref } from 'firebase/database';
import { rtdb } from './firebase';

/** How far this device's clock is from the server's, so every screen in a shared game counts together. */
let offset = 0, watching = false;
export function watchServerTime() {
  if (watching) return;
  watching = true;
  try { onValue(ref(rtdb, '.info/serverTimeOffset'), (s) => { const v = Number(s.val()); if (Number.isFinite(v)) offset = v; }); } catch { /* the device's own clock is used */ }
}
/** What the server's clock said just now, from an answer of its own. */
export const heardServerTime = (at: unknown) => { if (typeof at === 'number' && Number.isFinite(at)) offset = at - Date.now(); };
export const serverNow = () => Date.now() + offset;
