import { useSyncExternalStore } from 'react';

/** The day (or month) that passes at the left or the top while a finger moves, or nothing: then it is the page's own. Only what
    shows it listens, so the page isn't drawn again for every day that goes by. */
export type Passing = { now: () => number | null; set: (d: number | null) => void; on: (f: () => void) => () => void };
export function makePassing(): Passing {
  let day: number | null = null;
  const heard = new Set<() => void>();
  return { now: () => day, set: (d) => { if (d === day) return; day = d; heard.forEach((f) => f()); }, on: (f) => (heard.add(f), () => void heard.delete(f)) };
}
export const usePassing = (p: Passing) => useSyncExternalStore(p.on, p.now);
