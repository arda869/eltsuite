import type { Hit } from './world';

// How a thing answers a touch, the same in every game and look. The worlds move their things as before; on top of that, for
// a third of a second, the thing that was struck is squashed, springs past its size and settles, those beside it are
// pushed a little, and a new set of things comes in one after another. It is only how the picture is drawn: nothing here
// changes where a thing is, when a word is over or what others see.

export type Blow = 'right' | 'wrong' | 'part' | 'nudge' | 'arrive';
/** What a thing looks like now: how wide and high, how far to the side (in its own widths), and its turn. */
export type Bend = { sx: number; sy: number; dx: number; turn: number };
/** How long the drawn scene is held at the moment of contact, in seconds. The game's own clock goes on. */
export const HELD: Partial<Record<Blow, number>> = { right: 0.06, wrong: 0.08 };
const LONG: Record<Blow, number> = { right: 0.42, wrong: 0.36, part: 0.3, nudge: 0.2, arrive: 0.38 };

type Key = [at: number, sx: number, sy: number];
const RIGHT: Key[] = [[0, 1.12, 0.86], [0.09, 0.93, 1.16], [0.2, 1.05, 0.96], [0.31, 0.985, 1.015], [0.42, 1, 1]];
const PART: Key[] = [[0, 1.08, 0.9], [0.08, 0.96, 1.08], [0.19, 1.02, 0.985], [0.3, 1, 1]];
const smooth = (k: number) => k * k * (3 - 2 * k);
const along = (keys: Key[], q: number): [number, number] => {
  const i = keys.findIndex(([t]) => t > q); if (i < 0) return [1, 1]; if (!i) return [keys[0][1], keys[0][2]];
  const a = keys[i - 1], b = keys[i], k = smooth((q - a[0]) / (b[0] - a[0])); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
/** q seconds after the contact. null: it is over, and the thing is as its world put it. */
export function bend(how: Blow, q: number, /** Which side it is pushed to: 1 right, -1 left. */ side = 1): Bend | null {
  if (q >= LONG[how]) return null;
  if (how === 'arrive') { if (q <= 0) return { sx: 0.001, sy: 0.001, dx: 0, turn: 0 }; const k = q / LONG.arrive - 1, s = 1 + 2.2 * k ** 3 + 1.2 * k * k; return { sx: s, sy: s, dx: 0, turn: 0 }; }
  if (q < 0) return { sx: 1, sy: 1, dx: 0, turn: 0 };
  if (how === 'wrong') { const k = 1 - q / LONG.wrong, w = Math.sin(q * Math.PI * 2 * 9) * k; return { sx: 1 - 0.05 * k, sy: 1 - 0.05 * k, dx: w * 0.055, turn: w * 0.035 }; }
  if (how === 'nudge') { const w = Math.sin((q / LONG.nudge) * Math.PI); return { sx: 1, sy: 1, dx: side * 0.04 * w, turn: side * 0.02 * w }; }
  const [sx, sy] = along(how === 'right' ? RIGHT : PART, q); return { sx, sy, dx: 0, turn: 0 };
}

export type Struck = { hit: Hit; how: Blow; /** When, in ms of the page's own clock. */ at: number; side: number };
/** One thing is struck, and its neighbours feel it: 40 ms later for each that is farther. */
export function blows(how: 'right' | 'wrong' | 'part', hit: Hit, all: Hit[], now: number): Struck[] {
  const near = how === 'part' ? [] : all.filter((h) => h.id !== hit.id).sort((a, b) => Math.hypot(a.x - hit.x, a.y - hit.y) - Math.hypot(b.x - hit.x, b.y - hit.y)).slice(0, 3);
  return [{ hit, how, at: now, side: 1 }, ...near.map((h, i): Struck => ({ hit: h, how: 'nudge', at: now + 40 * (i + 1), side: h.x < hit.x ? -1 : 1 }))];
}
/** A new set comes in one after another, from the left. */
export const arrivals = (all: Hit[], now: number, each = 60): Struck[] => [...all].sort((a, b) => a.x - b.x || a.y - b.y).map((hit, i) => ({ hit, how: 'arrive', at: now + each * i, side: 1 }));
/** Those that still have something to show. One thing is struck once at a time: the newest counts. */
export function going(list: Struck[], more: Struck[], now: number): Struck[] {
  const ids = new Set(more.map((s) => s.hit.id)); return [...list.filter((s) => !ids.has(s.hit.id) && bend(s.how, (now - s.at) / 1000)), ...more];
}
