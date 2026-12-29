import type { How } from './playPlan';
import { walkTime } from './soundRules';

// Where things stand in the sound games, worked out without drawing anything: the worlds build their pictures from
// this, and the tests check with it that every name and sign can be read. Places are fractions of the frame, 0 to 1
// from the top left. `tall`: the frame of a phone held upright, 3 by 4 instead of 4 by 3.

type V3 = [number, number, number];
/** A camera: the point it looks at, from which direction and how far away. */
export type Cam = { look: V3; from: V3; far: number; tall: boolean };
export type Box = { l: number; t: number; r: number; b: number };
export const FOV = 36;
const HALF = Math.tan((FOV * Math.PI) / 360);
export const aspectOf = (tall: boolean) => (tall ? 3 / 4 : 4 / 3);

/** The camera's place and its three directions: right, up and forward. */
function axes(c: Cam) {
  const n = Math.hypot(...c.from), back = c.from.map((v) => v / n) as V3, eye = c.look.map((v, i) => v + back[i] * c.far) as V3;
  const m = Math.hypot(back[2], back[0]), right: V3 = [back[2] / m, 0, -back[0] / m], up: V3 = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  return { eye, right, up, on: back.map((v) => -v) as V3 };
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Where a point of the world is in the frame, and how high the frame is there, in the world's units. */
export function seenAt(c: Cam, p: V3): { x: number; y: number; high: number } {
  const { eye, right, up, on } = axes(c), d = p.map((v, i) => v - eye[i]) as V3, far = dot(d, on), high = 2 * HALF * far;
  return { x: 0.5 + dot(d, right) / (high * aspectOf(c.tall)), y: 0.5 - dot(d, up) / high, high };
}
/** What this place in the frame shows of the ground: the first point where the look from the camera meets it. */
export function standAt(c: Cam, x: number, y: number, ground: (x: number, z: number) => number): V3 {
  const { eye, right, up, on } = axes(c), a = (x - 0.5) * 2 * HALF * aspectOf(c.tall), b = (0.5 - y) * 2 * HALF, way = on.map((v, i) => v + right[i] * a + up[i] * b) as V3;
  const p = (t: number) => eye.map((v, i) => v + way[i] * t) as V3, under = (t: number) => { const q = p(t); return q[1] <= ground(q[0], q[2]); };
  let t = 4; while (t < 40 && !under(t)) t += 0.05;
  let lo = t - 0.05, hi = t; for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (under(mid)) hi = mid; else lo = mid; }
  return p(hi);
}
/** The part of the frame a flat thing covers that faces the front: its middle, width and height. */
export function boxAt(c: Cam, [x, y, z]: V3, w: number, h: number): Box {
  const all = [-1, 1].flatMap((i) => [-1, 1].map((j) => seenAt(c, [x + (i * w) / 2, y + (j * h) / 2, z])));
  return { l: Math.min(...all.map((p) => p.x)), r: Math.max(...all.map((p) => p.x)), t: Math.min(...all.map((p) => p.y)), b: Math.max(...all.map((p) => p.y)) };
}

// Sound safari -------------------------------------------------------------------------

/** The animals walk in one row in a wide frame. In a tall one they are twice as large, so every other one walks along
 * a bank behind the first. */
/** How far apart their signs are in a wide frame: near enough to each other to be read together. */
const NEAR = 0.32;
/** How much of the picture is past the screen at each side: a phone's is a little wider than the phone (playPlan.ts). */
export const pastEdge = ({ field: f }: { field: { x: number; w: number } }) => Math.max(0, f.x, 1 - f.x - f.w);
export const SAFARI = {
  ground: -3.55, sign: { w: 3.7, h: 1.8 },
  wide: { cam: { look: [0, 0.18, 0], from: [0, 0.06, 1], far: 15.1, tall: false } as Cam, board: 4.55, size: 0.98, lanes: [{ z: 0, up: 0, by: 1 }], hit: NEAR - 0.01, from: 0.05 },
  tall: { cam: { look: [0, -0.28, 0], from: [0, 0.1, 1], far: 11.5, tall: true } as Cam, board: 3.6, size: 0.86, lanes: [{ z: 0, up: 0, by: 0.63 }, { z: -3.2, up: 3.1, by: 0.8 }], hit: 0.43, from: 0.03 },
};
export const safariPlan = (tall: boolean) => (tall ? SAFARI.tall : SAFARI.wide);
/** Where the middle of the nth of `count` animals is across the frame, `s` seconds into the walk. They come in quickly, all of them, and are
 * slow in the middle, where their words are read next to each other: three in a row, or on a phone two by two. */
export function strollAt(n: number, s: number, to: 1 | -1, tall: boolean, count = 3): number {
  const [apart, k, row, slow, out] = tall ? [0.45, Math.floor(n / 2), Math.max(1, Math.ceil((count - (n % 2)) / 2)), 0.92, 0.75] : [NEAR, n, count, 0.9, 0.68], mid = (row - 1) / 2;
  const v = Math.max(-1.1, Math.min(1.1, (s / walkTime(count)) * 2 - 1)), x = 0.5 + (out + mid * apart) * (v - (slow * Math.sin(Math.PI * v)) / Math.PI) + (mid - k) * apart;
  return to === 1 ? x : 1 - x;
}
/** The nth animal's own row, and where it stands there. */
export function beastAt(n: number, x: number, tall: boolean): { at: V3; by: number } {
  const { cam, lanes } = safariPlan(tall), lane = lanes[n % lanes.length], y = SAFARI.ground + lane.up, mid = seenAt(cam, [0, y, lane.z]);
  return { at: [(x - 0.5) * mid.high * aspectOf(tall), y, lane.z], by: lane.by };
}
/** Its sign, when it is up. */
export function signAt(n: number, x: number, tall: boolean): Box {
  const { cam, board } = safariPlan(tall), { at, by } = beastAt(n, x, tall);
  return boxAt(cam, [at[0], at[1] + board * by, at[2] + 0.3 * by], (SAFARI.sign.w + 0.12) * by, (SAFARI.sign.h + 0.12) * by);
}
/** How far its sign is up, from 0 to 1. A sign is never past the edge: it is small until all of it is in the frame, so nobody reads half a word. */
export function signUp(n: number, x: number, tall: boolean, past = 0): number {
  const edge = Math.min(x, 1 - x) - past, b = signAt(n, x, tall), half = (b.r - b.l) / 2, t = Math.max(0, Math.min(1, tall ? (Math.min(b.l, 1 - b.r) - past + 0.1) / 0.1 : (edge / half - 0.72) / 0.4));
  return t * t * (3 - 2 * t);
}
/** How large the sign is when it is that far up. */
export const signSize = (up: number) => 0.3 + 0.7 * up;
/** What can be pressed of it: from the top of its sign to its feet, or to the sign of the row in front. */
export function beastHit(n: number, x: number, tall: boolean, past = 0): { x: number; y: number; w: number; h: number } {
  const p = safariPlan(tall), { at } = beastAt(n, x, tall), sign = signAt(n, x, tall), mid = (sign.l + sign.r) / 2, t = Math.max(0, sign.t), feet = seenAt(p.cam, at).y + 0.01, b = p.lanes.length > 1 && n % p.lanes.length ? Math.min(feet, signAt(0, x, tall).t) : feet;
  // Only what is in the frame: beside it stand the clue and the score.
  const l = Math.max(past, mid - p.hit / 2), r = Math.min(1 - past, mid + p.hit / 2);
  return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
}

/** Whether it can be pressed now: once its sign can be read. */
export const inSight = (n: number, x: number, tall: boolean, past = 0) => { const { from } = safariPlan(tall); return x > from + past && x < 1 - from - past && (!tall || signUp(n, x, tall, past) > 0.5); };

// Hot potato ---------------------------------------------------------------------------

/** One place at the picnic: where the feet are, how high somebody is and how wide their name is. */
export type Spot = { x: number; y: number; s: number; w: number };
const at = (x: number, y: number, s: number, w: number): Spot => ({ x, y, s, w }), flip = (p: Spot): Spot => ({ ...p, x: 1 - p.x });
/** Whoever has the potato is in the middle, under the prompt, and the others stand on both sides, never behind: `few` or `many` of them on the
 * right, and the same on the left. `mid`: the odd one, straight behind. */
const round = (n: number, holds: Spot, side: Spot[], mid?: Spot): Spot[] => {
  const others = n - 1, back = mid && others % 2 ? [mid] : [], right = Math.ceil((others - back.length) / 2), left = others - right - back.length;
  return [holds, ...side.slice(0, right), ...back, ...side.slice(0, left).map(flip).reverse()];
};
/** On its side and wide, everybody has places of their own for each number of people: worked out so that no name is covered, whoever has the potato. */
const SIDE = (n: number): Spot[] => [
  round(n, at(0.5, 0.936, 0.297, 0.186), [], at(0.5, 0.507, 0.306, 0.26)),
  round(n, at(0.5, 0.738, 0.46, 0.241), [at(0.801, 0.582, 0.34, 0.26)]),
  round(n, at(0.5, 0.93, 0.322, 0.197), [at(0.782, 0.728, 0.292, 0.216)], at(0.5, 0.492, 0.292, 0.214)),
  round(n, at(0.5, 0.789, 0.444, 0.256), [at(0.795, 0.477, 0.282, 0.225), at(0.749, 0.911, 0.282, 0.225)]),
  round(n, at(0.5, 0.908, 0.322, 0.187), [at(0.697, 0.772, 0.262, 0.183), at(0.872, 0.488, 0.262, 0.183)], at(0.5, 0.47, 0.262, 0.199)),
  round(n, at(0.5, 0.766, 0.447, 0.178), [at(0.848, 0.752, 0.146, 0.231), at(0.678, 0.92, 0.146, 0.229), at(0.803, 0.437, 0.146, 0.234)]),
  round(n, at(0.5, 0.934, 0.447, 0.176), [at(0.884, 0.393, 0.173, 0.184), at(0.744, 0.548, 0.144, 0.186), at(0.804, 0.823, 0.174, 0.192)], at(0.5, 0.329, 0.138, 0.184)),
][Math.max(0, n - 2)];
const WIDE = (n: number): Spot[] => [
  round(n, at(0.5, 0.789, 0.315, 0.17), [at(0.786, 0.776, 0.305, 0.2)]),
  round(n, at(0.5, 0.771, 0.3, 0.17), [at(0.685, 0.773, 0.229, 0.175), at(0.846, 0.687, 0.228, 0.174)]),
  round(n, at(0.5, 0.803, 0.326, 0.136), [at(0.86, 0.568, 0.128, 0.157), at(0.833, 0.776, 0.128, 0.185), at(0.69, 0.634, 0.129, 0.15)]),
  round(n, at(0.5, 0.785, 0.312, 0.138), [at(0.865, 0.564, 0.125, 0.147), at(0.676, 0.582, 0.124, 0.143), at(0.679, 0.79, 0.125, 0.142), at(0.857, 0.773, 0.124, 0.141)]),
][Math.max(0, Math.ceil((n - 3) / 2))];
const SEATS: Record<How, (n: number) => Spot[]> = {
  tall: (n) => round(n, at(0.5, 0.93, 0.35, 0.36), n > 5 ? [at(0.85, 0.91, 0.17, 0.26), at(0.85, 0.63, 0.17, 0.26), at(0.83, 0.36, 0.17, 0.28)] : [at(0.835, 0.8, 0.21, 0.28), at(0.79, 0.44, 0.21, 0.32)], at(0.5, 0.42, 0.2, 0.28)),
  side: SIDE, wide: WIDE,
};
/** Where everybody sits when there are n of them: first the one with the potato, then the others the way it goes round. */
export const picnic = (n: number, how: How): Spot[] => SEATS[how](Math.max(1, Math.min(8, n)));

export const PICNIC = {
  floor: -3.1,
  cam: (tall: boolean): Cam => ({ look: [0, 0, 0], from: [0, 0.24, 1], far: 13.85, tall }),
  /** Somebody 1 unit large: how high they are, with the longest ears, how wide, and the board with their name: its size,
   * where its top is, and how far in front of them. */
  high: 1.38, ears: 1.66, broad: 1.12, board: { w: 1.27, h: 0.43, top: 0.31, on: 0.52 },
};
/** The meadow: flat where the cloth lies, then a slope, higher for a tall frame, so nobody sits behind somebody else. */
export const meadow = (tall: boolean) => (x: number, z: number): number => {
  const [from, long, steep] = tall ? [-1.3, 7.4, 0.8] : [-1.5, 5.6, 1], s = from - z + 0.012 * x * x, low = PICNIC.floor - 0.16;
  if (s <= 0) return low - Math.max(0, z - 4) ** 2 * 0.02;
  const up = (q: number) => (q < 1.2 ? (steep * q * q) / 2.4 : steep * (q - 0.6));
  return low + (s < long ? up(s) : up(long) - (s - long) ** 2 * 0.09);
};
/** One place in the world: where the feet are, how large, and how much wider the name is than usual there. */
export function seatAt(p: Spot, tall: boolean): { at: V3; size: number; wide: number } {
  const cam = PICNIC.cam(tall), on = standAt(cam, p.x, p.y, meadow(tall)), { high } = seenAt(cam, on), size = (p.s * high) / PICNIC.high;
  return { at: on, size, wide: (p.w * high * aspectOf(tall)) / (PICNIC.board.w * size) };
}
/** What one seat covers in the frame: the name, and whoever sits there (with arms out and ears). */
export function seatBoxes(p: Spot, tall: boolean): { name: Box; body: Box } {
  const { at: [x, y, z], size, wide } = seatAt(p, tall), cam = PICNIC.cam(tall), { board: b } = PICNIC;
  return { name: boxAt(cam, [x, y + (b.top - (b.h * wide) / 2) * size, z + b.on * size], b.w * wide * size, b.h * wide * size), body: boxAt(cam, [x, y + (PICNIC.ears / 2) * size, z], PICNIC.broad * size, PICNIC.ears * size) };
}

/** The same places at a café table seen from above (the grown-up look). Each name stands on a card exactly where it is at
 * the picnic, with that person's plate behind it. tilt: how far a card leans back, to face us. */
export const CAFE = { top: -1.35, tilt: -0.62, cam: (tall: boolean): Cam => ({ look: [0, -0.55, -0.1], from: [0, 1.15, 1], far: 13.9, tall }) };
export function cafeAt(p: Spot, tall: boolean): { at: V3; size: number; wide: number } {
  const { name, body } = seatBoxes(p, tall), cam = CAFE.cam(tall), on = standAt(cam, (name.l + name.r) / 2, name.b, () => CAFE.top), high = seenAt(cam, on).high, across = high * aspectOf(tall), size = ((body.r - body.l) * across) / PICNIC.broad;
  return { at: on, size, wide: (0.95 * (name.r - name.l) * across) / (PICNIC.board.w * size) };
}
/** What a card covers in the frame, and the plate behind it. */
export function cafeBoxes(p: Spot, tall: boolean): { name: Box; plate: Box } {
  const { at: [x, y, z], size, wide } = cafeAt(p, tall), cam = CAFE.cam(tall), w = (PICNIC.board.w * wide * size) / 2, h = PICNIC.board.h * wide * size, back = plateBack(wide) * size, r = 0.56 * size;
  const box = (all: V3[]): Box => { const s = all.map((q) => seenAt(cam, q)); return { l: Math.min(...s.map((q) => q.x)), r: Math.max(...s.map((q) => q.x)), t: Math.min(...s.map((q) => q.y)), b: Math.max(...s.map((q) => q.y)) }; };
  return { name: box([-1, 1].flatMap((i) => [0, 1].map((k): V3 => [x + i * w, y + k * h * Math.cos(CAFE.tilt), z + k * h * Math.sin(CAFE.tilt)]))), plate: box([-1, 1].flatMap((i) => [-0.38, 0.38].map((k): V3 => [x + i * r, y, z + back + k * size]))) };
}
/** How far behind its card a plate lies, for somebody 1 unit large: clear of the card, seen from where we are. */
export const plateBack = (wide: number) => -(0.55 * wide + 0.42);

// Stress drums -------------------------------------------------------------------------

type DrumPlace = { x: number; z: number; r: number; h: number; by: number };
/** `most`: how wide the row of beats may be; `lamps`: how high in the frame the lanterns hang. */
export const DRUMS = {
  floor: -3.2,
  wide: { cam: { look: [0, 0.12, 0], from: [0, 0.2, 1], far: 13.85, tall: false } as Cam, small: { x: -3.05, z: 1.1, r: 1.7, h: 1.75, by: 0.8 } as DrumPlace, big: { x: 2.35, z: 1.1, r: 2.25, h: 2.1, by: 0.8 } as DrumPlace, row: 1.02, most: 11.2, lamps: -0.6 },
  tall: { cam: { look: [0, 0.75, 0], from: [0, 0.3, 1], far: 15, tall: true } as Cam, small: { x: -1.86, z: 1.5, r: 1.45, h: 2, by: 1 } as DrumPlace, big: { x: 1.5, z: 0.9, r: 1.95, h: 2.75, by: 1 } as DrumPlace, row: 4.35, most: 7, lamps: -0.7 },
};
export const drumsPlan = (tall: boolean) => DRUMS[tall ? 'tall' : 'wide'];
/** What can be pressed of a drum: all of it with its name, up to halfway to the other one. */
export function drumHit(big: boolean, tall: boolean): { x: number; y: number; w: number; h: number } {
  const p = drumsPlan(tall), side = (d: DrumPlace, k: number) => seenAt(p.cam, [d.x + k * d.r, DRUMS.floor + d.h, d.z]).x, mid = (side(p.small, 1) + side(p.big, -1)) / 2, d = big ? p.big : p.small;
  const l = big ? mid + 0.004 : Math.max(0, side(d, -1) - 0.01), r = big ? Math.min(1, side(d, 1) + 0.01) : mid - 0.004, t = seenAt(p.cam, [d.x, DRUMS.floor + d.h, d.z - d.r]).y - 0.03, b = Math.min(1, seenAt(p.cam, [d.x, DRUMS.floor, d.z + d.r]).y + 0.01);
  return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
}
