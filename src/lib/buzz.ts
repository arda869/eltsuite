// The phone answers a finger with a short vibration. This is the only place that vibrates (test/buzz.test.mjs checks it).
//
//   tick   a hold opens its menu or begins choosing; a swipe passes the point where letting go does it, or comes back over
//          it; what is carried is over a new place, or is put down; zoom reaches its limit; right in a minigame
//   pick   something is picked up
//   done   Check with everything right, handing in, a voice note begins or ends, a picture is taken, a minigame is won
//   no     Check with something wrong, a wrong PIN or code, wrong in a minigame
//
// Not for ordinary taps, typing, scrolling or messages, never on a computer, and never where it would tell a learner
// something the screen doesn't: in an exam nothing says whether an answer is right (afterCheck).
// Android browsers have navigator.vibrate. In the iPhone app its own haptics plugin does it, when the app has one.
// Anywhere else nothing happens.

import { IN_FILE } from '../offline/inFile';

export type Buzz = 'tick' | 'pick' | 'done' | 'no';
/** Ms on, off, on. */
export const PATTERN: Record<Buzz, number[]> = { tick: [10], pick: [16], done: [12, 60, 20], no: [36] };
/** The least time from the start of one to the start of the next. */
export const APART = 80;

const KEY = 'll.vibration';
let kept: boolean | null = null; // where nothing can be stored, the choice lasts as long as the page
/** The person's own choice, on this device. On until they turn it off. */
export function buzzOn(): boolean {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return kept !== false; }
}
export function setBuzz(on: boolean) {
  kept = on;
  try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off'); } catch { /* it lasts as long as the page */ }
}

type Haptics = { impact?: (o: { style: 'LIGHT' | 'MEDIUM' }) => Promise<unknown>; notification?: (o: { type: 'SUCCESS' | 'WARNING' }) => Promise<unknown> };
type Bridge = { isNativePlatform?: () => boolean; Plugins?: { Haptics?: Haptics } };
const haptics = (): Haptics | null => {
  try { const app = (globalThis as { Capacitor?: Bridge }).Capacitor; return (app?.isNativePlatform?.() && app.Plugins?.Haptics) || null; } catch { return null; }
};
const finger = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
/** A phone or a tablet that has a way to vibrate. A computer's browser may have the command, and nothing to do it with.
    A downloaded lesson has no settings to turn it off in, so it never vibrates. */
export const canBuzz = () => !IN_FILE && finger() && (!!haptics() || typeof navigator.vibrate === 'function');

let free = 0, waiting = 0;
function run(what: Buzz) {
  const pattern = PATTERN[what], long = pattern.reduce((a, b) => a + b, 0);
  free = performance.now() + Math.max(APART, long + 40);
  const app = haptics();
  try {
    if (app) void (what === 'tick' || what === 'pick' ? app.impact?.({ style: what === 'tick' ? 'LIGHT' : 'MEDIUM' }) : app.notification?.({ type: what === 'done' ? 'SUCCESS' : 'WARNING' }))?.catch?.(() => {});
    // Before the first tap on a page the browser refuses, and says so in its log.
    else if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(pattern);
  } catch { /* a phone that won't: nothing is lost */ }
}
/** One short vibration. Too soon after another, a tick or a pick is left out, and an answer waits its turn. */
export function buzz(what: Buzz) {
  if (!buzzOn() || !canBuzz()) return;
  const wait = free - performance.now();
  if (wait <= 0) { window.clearTimeout(waiting); return run(what); }
  if (what === 'tick' || what === 'pick') return;
  window.clearTimeout(waiting);
  waiting = window.setTimeout(() => { if (buzzOn()) run(what); }, wait);
}

/** What Check feels like, or null for nothing. `told`: this screen now shows which answers are right, and how many. In an
    exam that is never so. With no score to tell, it feels like handing in. */
export function afterCheck({ exam = false, told = true, score, total }: { exam?: boolean; told?: boolean; score: number; total: number }): Buzz | null {
  if (exam) return null;
  return told && score < total ? 'no' : 'done';
}

/** A size between two fingers, kept within its limits: a tick as it comes to one, and none while it stays there. */
export function within(was: number, wanted: number, least: number, most: number): number {
  const next = Math.max(least, Math.min(most, wanted));
  if (next !== wanted && next !== was) buzz('tick');
  return next;
}
