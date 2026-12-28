import type { Here } from './classicRules';
import type { MiniPlay } from './rules';
import { FRIENDS } from './soundRules';

// Who looks like what in a game that draws everybody. It is kept in the play, so everyone has a look of their own, the
// same on every screen and until the game ends, whoever comes and goes.

/** n: which character they are in the toy world. k: their picture in the simple look, an animal or a photo. */
export type Worn = { n: number; k: string };
/** Animals for somebody who has no picture, or whose picture somebody else in the game has already. */
export const SPARE = ['fox', 'owl', 'frog', 'panda', 'penguin', 'koala', 'chick', 'tiger', 'lion', 'rabbit', 'elephant', 'pig', 'monkey', 'whale', 'cow', 'hedgehog', 'dog', 'deer', 'zebra', 'giraffe', 'bear', 'mouse', 'turtle', 'raccoon'];
/** How many characters the toy world has (three/potato.ts). */
export const CHARACTERS = 16;
/** Free: worn by nobody so far, or when all are, by nobody who is there now. */
const free = <T>(all: T[], ever: Set<T>, here: Set<T>) => all.find((x) => !ever.has(x)) ?? all.find((x) => !here.has(x)) ?? all[ever.size % all.length];
const numbers = Array.from({ length: CHARACTERS }, (_, i) => i);
/** The play, with a look for everybody who has none yet. Whoever has a look keeps it. */
export function dressed(play: MiniPlay, people: Here[]): MiniPlay {
  const missing = people.filter((p) => !play.f?.[p.id]).sort((a, b) => Number(!a.avatar) - Number(!b.avatar) || (a.id < b.id ? -1 : 1));
  if (people.length < 2 || !missing.length) return play;
  // Nobody is given an animal that somebody else in the game has chosen.
  const f: Record<string, Worn> = { ...play.f }, own = people.flatMap((p) => p.avatar ?? []);
  for (const p of missing) {
    const ever = Object.values(f), here = people.flatMap((x) => f[x.id] ?? []), n = free(numbers, new Set(ever.map((x) => x.n)), new Set(here.map((x) => x.n)));
    f[p.id] = { n, k: p.avatar && !here.some((x) => x.k === p.avatar) ? p.avatar : free([...SPARE.slice(n), ...SPARE.slice(0, n)], new Set([...own, ...ever.map((x) => x.k)]), new Set([...own, ...here.map((x) => x.k)])) };
  }
  return { ...play, f };
}
/** Two screens dressed somebody at the same moment: what is saved stays, and a look that is taken now is given again. */
export function mergeWorn(mine: MiniPlay['f'], theirs: MiniPlay['f']): Record<string, Worn> {
  const f: Record<string, Worn> = { ...theirs };
  for (const [id, w] of Object.entries(mine ?? {})) if (!f[id] && !Object.values(f).some((x) => x.n === w.n || x.k === w.k)) f[id] = w;
  return f;
}
/** What this person looks like now. The friends on one screen for the whole room each have their own. */
export function wornBy(play: MiniPlay | null, people: Here[], id: string): Worn | undefined {
  const i = FRIENDS.findIndex((x) => x.id === id);
  return i >= 0 ? { n: i, k: SPARE[i] } : play ? dressed(play, people).f?.[id] : undefined;
}
