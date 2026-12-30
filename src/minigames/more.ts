import type { MiniItem } from './model';
import { playable } from './model';
import type { Zones } from './playPlan';

// What Balloon pop, Fruit catch and Speed sort add to the rules (rules.ts): the groups words are sorted into, how
// long a word waits, and where a balloon or a fruit is at a moment. Nothing is drawn here.

// How quickly things go ----------------------------------------------------------------

/** Easier at first and a little quicker at the end: how fast things move for the k-th question of n (from 0). Only the
 * place of the question counts, never how anybody is doing, so it is the same on every screen. */
export const quickness = (k: number, n: number) => { const at = (Math.max(0, k) + 0.5) / Math.max(1, n); return at < 0.25 ? 0.85 : at <= 0.75 ? 1 : 1.15; };
/** Seconds it takes to read these: never less than three. */
export const toRead = (all: string[]) => Math.max(3, 1.2 + 0.45 * all.reduce((n, w) => n + plain(w).split(' ').length, 0));

/** The same for Balloon pop and Fruit catch: a longer choice is never in the air for less time than it takes to read. */
export const pickPace = (game: string, k: number, n: number, all: string[]) => Math.min(quickness(k, n), game === 'fruit' ? (FLIGHT * 0.8) / Math.max(...all.map((w) => toRead([w])), 3) : 9);

/** Pop-ups: when a lot comes up and goes. up: seconds its words stay up to be read; wave: from one lot to the next. */
export const PEEK = 0.35, STEPS_UP = [0, 0.16, 0.4];
export const popTimes = (k: number, n: number, all: string[]) => { const at = (Math.max(0, k) + 0.5) / Math.max(1, n), up = Math.max(at < 0.25 ? 5.2 : at <= 0.75 ? 4.5 : 3.8, toRead(all)); return { up, wave: up + 1.25 }; };
/** How far up the j-th of a lot is, `into` seconds after the lot began: 0 down, 0.2 when only its ears are to be seen, 1 up. */
export const popAt = (into: number, j: number, up: number, calm = false) => { const t = into - (calm ? 0 : STEPS_UP[j % 3]); return t < 0 || t > PEEK + up ? 0 : t < PEEK && !calm ? 0.2 : 1; };
/** How far out it is drawn on its way up: its ears first, then all of it with a small spring. */
export const popRise = (up: number, calm = false) => { if (up <= 0.2) return up * 1.1; const k = (up - 0.2) / 0.8; return 0.22 + 0.78 * (1 - (1 - k) ** 3 + (calm ? 0 : Math.sin(k * Math.PI) * 0.11)); };
/** The three that come up: the right word and two others, each in its slot. One that was tried already gives its slot to
 * the next one nobody has tried, so the right word is not left alone. */
export function popWords(answer: string, others: string[], tried: string[], mixed: <X>(list: X[], seed: string) => X[], seed: string): string[] {
  const all = mixed(others, seed), spare = all.slice(2).filter((w) => !tried.includes(w)), two = all.slice(0, 2).map((w) => (tried.includes(w) ? spare.shift() ?? w : w));
  return mixed([0, 1, 2], seed + 'w').map((i) => [answer, ...two][i]).filter((w) => w !== undefined);
}

// Speed sort ---------------------------------------------------------------------------

export const MOST_GROUPS = 4;
const plain = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ');
const key = (s: string) => plain(s).toLocaleLowerCase('en');
/** The groups, named as the teacher first wrote them, in the order they come. “Noun” and “noun ” are one group. */
export function groupsOf(items: MiniItem[]): string[] {
  const seen = new Map<string, string>();
  for (const i of playable(items)) if (!seen.has(key(i.c))) seen.set(key(i.c), plain(i.c));
  return [...seen.values()];
}
export const groupAt = (groups: string[], c: string) => groups.findIndex((g) => key(g) === key(c));
/** What the teacher should change before the words can be sorted, or '' when they can. */
export function sortProblem(items: MiniItem[]): string {
  const n = groupsOf(items).length;
  if (!playable(items).length) return '';
  if (n < 2) return 'All the words are in one group. Give at least two groups, for example “Noun” and “Verb”.';
  if (n > MOST_GROUPS) return `There are ${n} groups. Speed sort can have up to four, so put some of them together.`;
  return '';
}
/** Seconds a word stays on the belt before it comes round again: plenty at first, a little less with each word,
 * never less than five. Longer words get longer. */
export const beltSeconds = (done: number, word: string) => Math.max(5, 11 - done * 0.4) + Math.min(3, Math.max(0, word.length - 8) * 0.2);

// The frame, and what moves in it ---------------------------------------------------------
//
// Everything that moves is worked out from the time since the word came, so two devices showing the same copy show
// the same moment. Four words at most are on their way, in two columns, so they stay large on a phone. No sign comes
// nearer the sides of the frame than EDGE, and no sign ever covers another one (test/minigames-more.test.mjs).

/** The frame in world units: it stands facing the viewer, its middle at 0, 0. */
export const FIELD = { w: 40 / 3, h: 10 };
/** The part of the frame's width kept free at each side. */
export const EDGE = 0.03;
/** How many words there are at once. */
export const PICKS = 4;
/** Where the words of Balloon pop and Fruit catch go by: a sign with its border, how far each column is from the middle, and how high the
 * part under the clue is. Its foot is always the foot of the frame, 5 under the middle. */
export type PickField = { sign: { w: number; h: number }; lane: number; top: number };
/** The part of the picture these two have, from its place on the screen (playPlan.ts). The words use its width and its height; they take as
 * long as ever to go by. */
export function pickField(z?: Zones): PickField {
  if (!z) return { sign: { w: 5.32, h: 1.96 }, lane: 3.38, top: 5 };
  const w = z.field.w * FIELD.w; return { sign: { w: Math.min(w * 0.4, 7.4), h: z.how === 'tall' ? 2.3 : 1.96 }, lane: Math.min(w * 0.2535, 5.2), top: 5 - z.field.y * FIELD.h };
}
/** The part of a word that can be pressed: none of it past the foot or the top of the picture, where a word comes in or goes out. */
export const within = (top: number, foot: number, f: { y: number; h: number }) => { const t = Math.max(top, f.y), b = Math.min(foot, f.y + f.h); return { y: (t + b) / 2, h: b - t }; };
/** The same from side to side: a word that comes in or goes out there. */
export const across = (left: number, right: number, f: { x: number; w: number }) => { const l = Math.max(left, f.x), r = Math.min(right, f.x + f.w); return { x: (l + r) / 2, w: r - l }; };
const USUAL = pickField();
/** Where a sign is: its middle, how near the viewer, how it leans, and its size. */
export type Place = { x: number; y: number; z: number; lean: number; size: number };
const column = (i: number, f: PickField) => (i % 2 ? 1 : -1) * f.lane;
/** Between these heights all of a word is in the picture, so it can be pressed: from the foot up to the clue. Everything that flies is there at the
 * same moments on every screen, so nobody has longer to answer: a higher picture only has a longer way. */
export const wayOf = (f: PickField) => { const edge = (f.sign.h + 0.12) * 0.38; return { foot: edge - 5, clue: f.top - edge }; };
const AS_DRAWN = wayOf(USUAL);
const part = (v: number) => Math.min(1, Math.max(0, v)), smooth = (v: number) => { const k = part(v); return k * k * (3 - 2 * k); };

/** Seconds for a balloon to rise from below the picture to above it. */
export const RISE = 12;
/** How far up balloon i is, 0 (just below the picture) to 1 (just above it), or null before it first comes up. The
 * two in a column are half the way apart, so they never touch. One that has gone past comes back from below. */
export function riseAt(t: number, i: number): number | null {
  const k = t / RISE + [0.55, 0.38, 0.05, -0.12][i % PICKS];
  return k < 0 ? null : k % 1;
}
export function balloonAt(t: number, i: number, calm = false, f = USUAL): Place | null {
  if (calm) return { x: column(i, f), y: i < 2 ? f.top * 0.75 - 2.7 : f.top * 0.15 - 4.3, z: 0, lean: 0, size: 1 };
  const k = riseAt(t, i); if (k === null) return null;
  const { foot, clue } = wayOf(f), up = (k * 16.6 - 10.4 - AS_DRAWN.foot) / (AS_DRAWN.clue - AS_DRAWN.foot);
  return { x: column(i, f) + Math.sin(t * 0.7 + i * 1.9) * f.lane * 0.036, y: foot + up * (clue - foot), z: 0, lean: Math.sin(t * 0.9 + i * 2.3) * 0.028, size: 1 };
}
/** A balloon that is let go, q seconds later: up from the upper half, down into the clouds from the lower one, so it
 * never meets the other one of its column. */
export const balloonGone = (p: Place, q: number, f = USUAL): Place => ({ ...p, y: p.y + (p.y > (f.top - 5) / 2 ? 1 : -1) * (2 * q + 16 * q * q), z: -Math.min(1.5, q * 4), lean: p.lean + Math.sin(q * 26) * 0.08 * Math.max(0, 1 - q * 1.6) });
/** Where the word of the burst balloon comes down to. */
export const LANDED = -1.4, landedAt = (top = USUAL.top) => top * 0.5 - 3.9;
/** How far down the parachute is, 0 to 1, q seconds after the burst. */
export const dropped = (q: number, calm = false) => part((q - 0.2) / (calm ? 0.5 : 1.15));
export function dropAt(p: Place, q: number, calm = false, top = USUAL.top): Place {
  const f = dropped(q, calm), k = smooth(f), y = Math.min(top - 1.6, Math.max(-3.6, p.y));
  return { x: p.x * (1 - k) + (calm ? 0 : -Math.sign(p.x) * Math.sin(f * Math.PI * 2) * 0.2), y: y + (landedAt(top) - y) * k, z: 0.6 * k, lean: calm ? 0 : Math.sin(q * 5.2) * 0.1 * (1 - f) * part(f * 4), size: 1 - k * 0.12 };
}

/** Seconds a fruit is in the air. Its column is empty for as long again, less a moment, and the other fruit of the
 * column flies then. */
export const FLIGHT = 4.6;
/** How far through its flight fruit i is, 0 to 1, or null while it is down. The first is up at once. */
export function flightAt(t: number, i: number): number | null {
  const gap = 0.35, round = (FLIGHT + gap) * 2, at = t - [0, round / 4, round / 2, (round * 3) / 4][i % PICKS];
  if (at < 0) return null;
  const k = (at % round) / FLIGHT;
  return k <= 1 ? k : null;
}
/** Where a fruit is on its way: x from 0 to 1 along the throw, h its height, 1 at the top. It lingers near the top,
 * so its word can be read. */
export function arcAt(k: number): { x: number; h: number } {
  const s = part(k) * 2 - 1, slow = Math.sign(s) * Math.pow(Math.abs(s), 1.6);
  return { x: (slow + 1) / 2, h: 1 - slow * slow };
}
/** How high the first fruit of a column flies: the fruit itself still has room under the clue. */
export const topOf = (f: PickField) => Math.min(6.4, f.top - 3.6);
/** The sign of fruit i. The fruit itself stands above it. */
export function fruitAt(t: number, i: number, calm = false, f = USUAL): Place | null {
  if (calm) return { x: column(i, f), y: i < 2 ? f.top * 0.6 - 1.65 : -3.3, z: 0, lean: 0, size: 1 };
  const k = flightAt(t, i);
  if (k === null) return null;
  const a = arcAt(k), side = i % 2 ? 1 : -1, { foot } = wayOf(f), least = i < 2 ? 0 : 0.8, high = topOf(f) - least, was = 1.4 - least, up = (-9 + a.h * (9 + was) - AS_DRAWN.foot) / (was - AS_DRAWN.foot);
  return { x: column(i, f) + side * (0.05 - a.x * 0.1) * (f.lane / USUAL.lane), y: foot + up * (high - foot), z: 0, lean: (0.5 - a.x) * side * 0.12, size: 1 };
}
/** A fruit nobody wants drops into the grass. */
export const fruitGone = (p: Place, q: number): Place => ({ ...p, x: p.x + Math.sign(p.x) * q * 6, y: p.y + 0.6 * q - 24 * q * q, lean: p.lean + (p.x > 0 ? -1 : 1) * Math.min(0.5, q * q * 3) });
/** Seconds until a fruit that falls from height `from` is down at height `to`: it bursts there. */
export const fallsFor = (from: number, to: number) => { const h = Math.max(0, from - to); return (0.6 + Math.sqrt(0.36 + 96 * h)) / 48; };
/** Where drop n of a burst fruit is, q seconds after: to the side, up and nearer, in units. null: it is down. */
export const DROPS = 12;
export function dropOf(n: number, q: number): [number, number, number] | null {
  const a = (n / DROPS) * Math.PI * 2 + 0.4, out = 1.5 + ((n * 7) % 5) * 0.42, up = 3 + ((n * 5) % 4) * 0.9, y = up * q - 11 * q * q; return q < 0 || y < 0 ? null : [Math.cos(a) * out * q, y, Math.sin(a) * out * q];
}
/** How near the basket a caught fruit is, 0 to 1, and where its word is then. */
export const CATCH = 0.65;
export const caughtBy = (q: number, calm = false) => part(q / (calm ? 0.4 : CATCH));
export const BASKET = -2.3;
/** How far along that is, 0 to 1: it hangs for a moment first, so the others are out of its way before it crosses over. */
export const alongBy = (q: number, calm = false) => { const k = caughtBy(q, calm); return calm ? k * k * (2 - k) : k ** 3; };
export function catchAt(p: Place, q: number, calm = false, top = USUAL.top): Place {
  const k = caughtBy(q, calm), e = alongBy(q, calm), y = Math.min(top - 3.4, Math.max(-3, p.y)), up = smooth((q - (calm ? 0.4 : CATCH)) / 0.3);
  return { x: p.x * (1 - e), y: y + (BASKET - y) * e + (calm ? 0 : Math.sin(k * Math.PI) * 1.6) + up * 1.35, z: 1.2 * e, lean: calm ? 0 : p.lean * (1 - k), size: 1 - e * 0.25 };
}

/** Where the word is on the belt, from the middle of the frame. It comes in, slows down while all of it can be read,
 * leaves, and comes round again. */
export function beltX(t: number, seconds: number, far: number): number {
  const s = ((Math.max(0, t) / seconds + 0.12) % 1) * 2 - 1;
  return far * (0.24 * s + 0.76 * s * s * s);
}
