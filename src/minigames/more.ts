import type { MiniItem } from './model';
import { playable } from './model';

// What Balloon pop, Fruit catch and Speed sort add to the rules (rules.ts): the groups words are sorted into, how
// long a word waits, and where a balloon or a fruit is at a moment. Nothing is drawn here.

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
  if (n > MOST_GROUPS) return `There are ${n} groups. Speed sort takes up to four, so put some of them together.`;
  return '';
}
/** Seconds a word stays on the belt before it comes round again: plenty at first, a little less with each word,
 * never less than five. Longer words get longer. */
export const beltSeconds = (done: number, word: string) => Math.max(5, 11 - done * 0.4) + Math.min(3, Math.max(0, word.length - 8) * 0.2);

// Balloon pop and Fruit catch ------------------------------------------------------------
//
// Everything that moves is worked out from the time since the word came, so two devices showing the same copy show
// the same moment. Four at most are on their way, in two columns, so words stay large on a phone.

export const PICKS = 4;
/** Seconds for a balloon to rise from below the picture to above it. */
export const RISE = 12;
/** How far up balloon i is, 0 (just below the picture) to 1 (just above it), or null before it first comes up. The
 * two in a column are half the way apart, so they never touch. One that has gone past comes back from below. */
export function riseAt(t: number, i: number): number | null {
  const k = t / RISE + [0.55, 0.38, 0.05, -0.12][i % PICKS];
  return k < 0 ? null : k % 1;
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
  const s = Math.min(1, Math.max(0, k)) * 2 - 1, slow = Math.sign(s) * Math.pow(Math.abs(s), 1.6);
  return { x: (slow + 1) / 2, h: 1 - slow * slow };
}

/** How far along the belt a word is, 0 to 1, and round again. It comes in a little way at once. */
export const beltAt = (t: number, seconds: number) => (Math.max(0, t) / seconds + 0.16) % 1;
