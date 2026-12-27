import { climbOf, goLength, FIRST, pileOf, prizesFor, safeFor, stepOf } from './prizeRules';
import type { World, WorldApi } from './world';

// What the drawings of Top prize and Double or nothing show, for every look: how far up somebody is, or how many coins they have.
// The question, its answers and the helps are not drawn: they are on a card of their own (QuizCard.tsx), with the sounds.

const none = { load: () => { /* The moment says it all. */ }, change: () => { /* The same. */ }, press: () => { /* Nothing here is pressed. */ } } satisfies Pick<World, 'load' | 'change' | 'press'>;
const near = (a: number, b: number, dt: number, calm: boolean, speed = 5) => (calm || Math.abs(a - b) < 0.002 ? b : a + (b - a) * Math.min(1, dt * speed));

/** Seconds of one jump up. */
export const CLIMB = 0.42;
/** How flat somebody is, so long after they landed: 0 as they are. */
export const landed = (q: number) => (q < 0.3 ? Math.sin((q / 0.3) * Math.PI) * 0.18 * (1 - q) : 0);
export type ClimbView = { /** The step being played for. */ at: number; /** The step they stand on: -1 is the ground. It moves there. */ on: number; /** The step they are going to. */ to: number; done: number; money: number; /** Seconds since the last right answer. */ won: number; just: boolean; falling: boolean; /** An answer was given, and nobody knows yet. */ held: boolean; /** Seconds since they landed on a step. */ land: number; out: boolean };
export function climber(api: WorldApi) {
  const steps = goLength(api.game) || 10, prizes = prizesFor(steps), safe = safeFor(steps);
  const v: ClimbView = { at: 0, on: -1, to: -1, done: 0, money: 0, won: 9, just: false, falling: false, held: false, land: 9, out: false }; let ready = false;
  return { v, steps, prizes, safe, world: none, tick: (dt: number) => {
    const c = api.now(); if (!c) return ready; const n = climbOf(c.game, c.play), to = n.out ? n.safeAt : n.done - 1;
    v.just = ready && n.done > v.done; v.won = v.just ? 0 : v.won + dt; v.at = n.out ? -2 : Math.min(steps - 1, stepOf(c)); v.done = n.out ? n.safeAt + 1 : n.done; v.money = n.money; v.to = to; v.falling = v.on > to + 0.1;
    v.held = c.held !== undefined; v.out = n.out; v.land += dt;
    // Up in one jump, and a landing; down it slides.
    if (ready && !v.falling && !api.calm && v.on < to) { v.on = Math.min(to, v.on + dt / CLIMB); if (v.on >= to) v.land = 0; } else v.on = ready ? near(v.on, to, dt, api.calm, 3.5) : to;
    ready = true; return true;
  } };
}

export const HEAPS = 5;
export type PileView = { pile: number; /** The heap that is the pile now, 0 to 4. The one after it is the next. */ at: number; /** How much of each heap is there, 0 to 1. */ up: number[]; /** Which of the places each heap stands in: the pile now is always in the last, with the next one beside it. */ place: number[]; won: number; just: boolean; lost: boolean };
export function piles(api: WorldApi) {
  const v: PileView = { pile: FIRST, at: 0, up: Array.from({ length: HEAPS }, (_, i) => (i ? 0 : 1)), place: Array.from({ length: HEAPS }, () => HEAPS - 1), won: 9, just: false, lost: false }; let ready = false;
  return { v, world: none, tick: (dt: number) => {
    const c = api.now(); if (!c) return ready; const { pile } = pileOf(c.play), times = Math.round(Math.log2(pile / FIRST));
    v.just = ready && pile > v.pile; v.won = v.just ? 0 : v.won + dt; v.pile = pile; v.at = Math.min(HEAPS - 1, times); v.lost = c.ended && !c.play.a[c.i]?.r;
    v.up = v.up.map((u, i) => near(ready ? u : i <= v.at ? 1 : 0, i <= v.at ? 1 : 0, dt, api.calm, 6));
    v.place = v.place.map((p, i) => { const to = HEAPS - 1 - v.at + i; return i > v.at ? (v.up[i] < 0.02 ? HEAPS - 1 : p) : ready ? near(p, to, dt, api.calm, 7) : to; }); ready = true; return true;
  } };
}
/** A place between two of these. */
export const along = (xs: readonly number[], p: number) => { const a = Math.max(0, Math.floor(p)), t = p - a; return xs[a] + ((xs[a + 1] ?? xs[a]) - xs[a]) * t; };
/** Half way from one place to the next, in a hop. */
export function between(places: (i: number) => [number, number], on: number, high: number): [number, number] {
  const a = Math.floor(on), t = on - a; if (t < 0.002) return places(a); const p = places(a), q = places(a + 1);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + Math.sin(t * Math.PI) * high];
}
/** The shelf and its jars (across, how wide, how many coins), and how low the bunting hangs. The largest jar, with its lid, stays under that. */
export const SHELF = { LINE: 338, BUNTING: 66 + 19 + 30, J: [[196, 56, 1], [270, 66, 2], [354, 80, 4], [456, 100, 8], [582, 122, 16], [770, 144, 26]] } as const;
