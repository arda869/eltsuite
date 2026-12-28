import { climbOf, goLength, prizesFor, safeFor, stepOf } from './prizeRules';
import { opened } from './prizePlan';
import type { World, WorldApi } from './world';

// What the drawings of Top prize show, for every look: how far up somebody is. For the coins of Double or nothing, see coinsPlan.ts.
// The question, its answers and the helps are not drawn: they are on a card of their own (QuizCard.tsx), with the sounds.

const none = { load: () => { /* The moment says it all. */ }, change: () => { /* The same. */ }, press: () => { /* Nothing here is pressed. */ } } satisfies Pick<World, 'load' | 'change' | 'press'>;
const near = (a: number, b: number, dt: number, calm: boolean, speed = 5) => (calm || !dt || Math.abs(a - b) < 0.002 ? b : a + (b - a) * Math.min(1, dt * speed));

/** Seconds of one jump up. */
export const CLIMB = 0.42;
/** How flat somebody is, so long after they landed: 0 as they are. */
export const landed = (q: number) => (q < 0.3 ? Math.sin((q / 0.3) * Math.PI) * 0.18 * (1 - q) : 0);
export type ClimbView = { /** The step being played for. */ at: number; /** The step they stand on: -1 is the ground. It moves there. */ on: number; /** The step they are going to. */ to: number; done: number; money: number; /** Seconds since the last right answer. */ won: number; just: boolean; falling: boolean; /** An answer was given, and nobody knows yet. */ held: boolean; /** Seconds since they landed on a step. */ land: number; out: boolean };
export function climber(api: WorldApi) {
  const steps = goLength(api.game) || 10, prizes = prizesFor(steps), safe = safeFor(steps);
  const v: ClimbView = { at: 0, on: -1, to: -1, done: 0, money: 0, won: 9, just: false, falling: false, held: false, land: 9, out: false }; let ready = false;
  return { v, steps, prizes, safe, world: none, tick: (dt: number) => {
    const c = api.now(); if (!c) return ready; const n = climbOf(c.game, c.play); if (c.ended && c.play.a[c.i]?.r && !opened(c.game, c.play, c, c.g)) n.done -= 1; const to = n.out ? n.safeAt : n.done - 1;
    v.just = ready && n.done > v.done; v.won = v.just ? 0 : v.won + dt; v.at = n.out ? -2 : Math.min(steps - 1, stepOf(c)); v.done = n.out ? n.safeAt + 1 : n.done; v.money = n.money; v.to = to; v.falling = v.on > to + 0.1;
    v.held = c.held !== undefined; v.out = n.out; v.land += dt;
    // Up in one jump, and a landing; down it slides.
    if (ready && dt && !v.falling && !api.calm && v.on < to) { v.on = Math.min(to, v.on + dt / CLIMB); if (v.on >= to) v.land = 0; } else v.on = ready ? near(v.on, to, dt, api.calm, 3.5) : to;
    ready = true; return true;
  } };
}

/** Half way from one place to the next, in a hop. */
export function between(places: (i: number) => [number, number], on: number, high: number): [number, number] {
  const a = Math.floor(on), t = on - a; if (t < 0.002) return places(a); const p = places(a), q = places(a + 1);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + Math.sin(t * Math.PI) * high];
}
