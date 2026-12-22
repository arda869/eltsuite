import { norm as plain } from '../search/engine';

// Finding a sound effect by its name (accents and capitals don’t matter), and the ones used lately.

// Every word typed must be in the name; names that start with what was typed come first.
export function findEffects<T extends { label: string }>(all: T[], query: string): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const start = plain(query).trim();
  return all.filter((x) => words.every((w) => plain(x.label).includes(w)))
    .map((x, i) => ({ x, i, first: plain(x.label).startsWith(start) ? 0 : 1 }))
    .sort((a, b) => a.first - b.first || a.i - b.i).map(({ x }) => x);
}

export const usedLately = (kept: string[], k: string) => [k, ...kept.filter((x) => x !== k)].slice(0, 5);
