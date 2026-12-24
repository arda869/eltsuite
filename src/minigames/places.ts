import { WALK, walkAt, walkTime } from './soundRules';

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
export const SAFARI = {
  ground: -3.55, sign: { w: 3.62, h: 1.22 },
  wide: { cam: { look: [0, -0.75, 0], from: [0, 0.13, 1], far: 13.85, tall: false } as Cam, board: 3.78, size: 1.02, lanes: [{ z: 0, up: 0, by: 1 }], hit: WALK.wide - 0.02, from: 0.05 },
  tall: { cam: { look: [0, -0.28, 0], from: [0, 0.1, 1], far: 11.5, tall: true } as Cam, board: 3.2, size: 0.82, lanes: [{ z: 0, up: 0, by: 1 }, { z: -3.2, up: 2.75, by: 1.2 }], hit: 0.62, from: 0.03 },
};
export const safariPlan = (tall: boolean) => (tall ? SAFARI.tall : SAFARI.wide);
const DWELL = 0.45;
/** Where the middle of the nth animal is across the frame, `s` seconds into the walk. A walk takes the same time in both
 * frames. In the tall one each comes in quickly and is slower in the middle, where its word can be read whole. */
export function strollAt(n: number, s: number, to: 1 | -1, tall: boolean): number {
  if (!tall) return walkAt(n, s, to);
  const one = walkTime(1), v = Math.max(-1.2, Math.min(1.2, ((s - n * WALK.apart * WALK.cross) / one) * 2 - 1)), x = 0.5 + 0.84 * (v - (DWELL * Math.sin(Math.PI * v)) / Math.PI);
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
/** How far its sign is up, from 0 to 1. In a wide frame the clue can stand beside it, so a sign is never past the edge. */
export function signUp(n: number, x: number, tall: boolean): number {
  const edge = Math.min(x, 1 - x), b = signAt(n, x, tall), half = (b.r - b.l) / 2, t = Math.max(0, Math.min(1, tall ? (edge + 0.1) / 0.16 : (edge / half - 0.72) / 0.4));
  return t * t * (3 - 2 * t);
}
/** How large the sign is when it is that far up. */
export const signSize = (up: number) => 0.3 + 0.7 * up;
/** What can be pressed of it: from the top of its sign to its feet, or to the sign of the row in front. */
export function beastHit(n: number, x: number, tall: boolean): { x: number; y: number; w: number; h: number } {
  const p = safariPlan(tall), { at } = beastAt(n, x, tall), sign = signAt(n, x, tall), mid = (sign.l + sign.r) / 2, t = Math.max(0, sign.t), feet = seenAt(p.cam, at).y + 0.01, b = p.lanes.length > 1 && n % p.lanes.length ? Math.min(feet, signAt(0, x, tall).t) : feet;
  // Only what is in the frame: beside it stand the clue and the score.
  const l = Math.max(0, mid - p.hit / 2), r = Math.min(1, mid + p.hit / 2);
  return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
}

// Hot potato ---------------------------------------------------------------------------

/** One place at the picnic: where the feet are, how high somebody is and how wide their name is. */
export type Spot = { x: number; y: number; s: number; w: number };
const at = (x: number, y: number, s: number, w: number): Spot => ({ x, y, s, w }), flip = (p: Spot): Spot => ({ ...p, x: 1 - p.x });
/** The way round from the holder's right to their left: `half` is the right side, from the front. `mid`: straight behind. */
const round = (holds: Spot, half: Spot[], mid?: Spot) => [holds, ...half, ...(mid ? [mid] : []), ...half.map(flip).reverse()];
const HW = at(0.5, 0.86, 0.4, 0.25), HT = at(0.5, 0.875, 0.33, 0.36), HN = at(0.5, 0.875, 0.3, 0.31), FW = at(0.82, 0.86, 0.32, 0.23), FT = at(0.835, 0.9, 0.24, 0.25);
const WIDE: Spot[][] = [
  [HW], [at(0.31, 0.85, 0.46, 0.27), at(0.71, 0.76, 0.42, 0.29)], round(HW, [at(0.82, 0.82, 0.38, 0.25)]), round(HW, [FW], at(0.5, 0.26, 0.2, 0.24)), round(HW, [FW, at(0.77, 0.37, 0.28, 0.23)]),
  round(HW, [FW, at(0.79, 0.37, 0.27, 0.23)], at(0.5, 0.26, 0.2, 0.22)), round(HW, [FW, at(0.86, 0.36, 0.26, 0.2), at(0.63, 0.27, 0.2, 0.2)]), round(HW, [FW, at(0.875, 0.35, 0.24, 0.175), at(0.69, 0.27, 0.2, 0.175)], at(0.5, 0.27, 0.2, 0.175)),
];
const TALL: Spot[][] = [
  [HT], [HT, at(0.5, 0.36, 0.27, 0.46)], round(HT, [at(0.74, 0.37, 0.28, 0.41)]), round(HN, [FT], at(0.5, 0.36, 0.27, 0.42)), round(HN, [FT, at(0.74, 0.38, 0.28, 0.4)]),
  round(HN, [FT, at(0.83, 0.5, 0.25, 0.27)], at(0.5, 0.36, 0.25, 0.3)), round(HN, [at(0.835, 0.905, 0.21, 0.25), at(0.835, 0.59, 0.21, 0.25), at(0.75, 0.265, 0.2, 0.38)]), round(HN, [at(0.835, 0.905, 0.21, 0.25), at(0.835, 0.59, 0.21, 0.25), at(0.83, 0.27, 0.2, 0.27)], at(0.5, 0.36, 0.25, 0.29)),
];
/** Where everybody sits when there are n of them: first the one with the potato, then the others the way it goes round. */
export const picnic = (n: number, tall: boolean): Spot[] => (tall ? TALL : WIDE)[Math.max(0, Math.min(8, n) - 1)];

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
  wide: { cam: { look: [0, 0, 0], from: [0, 0.2, 1], far: 13.85, tall: false } as Cam, small: { x: -2.75, z: 1.1, r: 1.18, h: 1.45, by: 1 } as DrumPlace, big: { x: 2.05, z: 1.1, r: 1.95, h: 2.15, by: 1 } as DrumPlace, row: 2.35, most: 11, lamps: 0.07 },
  tall: { cam: { look: [0, 0.75, 0], from: [0, 0.3, 1], far: 15, tall: true } as Cam, small: { x: -1.86, z: 1.5, r: 1.45, h: 2, by: 1 } as DrumPlace, big: { x: 1.5, z: 0.9, r: 1.95, h: 2.75, by: 1 } as DrumPlace, row: 3.75, most: 6.4, lamps: -0.01 },
};
export const drumsPlan = (tall: boolean) => (tall ? DRUMS.tall : DRUMS.wide);
/** What can be pressed of a drum: all of it with its name, up to halfway to the other one. */
export function drumHit(big: boolean, tall: boolean): { x: number; y: number; w: number; h: number } {
  const p = drumsPlan(tall), side = (d: DrumPlace, k: number) => seenAt(p.cam, [d.x + k * d.r, DRUMS.floor + d.h, d.z]).x, mid = (side(p.small, 1) + side(p.big, -1)) / 2, d = big ? p.big : p.small;
  const l = big ? mid + 0.004 : Math.max(0, side(d, -1) - 0.01), r = big ? Math.min(1, side(d, 1) + 0.01) : mid - 0.004, t = seenAt(p.cam, [d.x, DRUMS.floor + d.h, d.z - d.r]).y - 0.03, b = Math.min(1, seenAt(p.cam, [d.x, DRUMS.floor, d.z + d.r]).y + 0.01);
  return { x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
}
