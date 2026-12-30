import type { Sentence } from './sentenceTimes';

// The sentences learners played again most, as totals for a class. A recording is counted in cells of two seconds, so
// nothing depends on the script, which a learner may not have. On a learner’s device: which cells were heard a second
// time after going back. For the teacher: the cells as sentences again.

export const CELL = 2;
/** Fewer learners than this and a total would say who it was. */
export const FEWEST = 3;
const BACK = 1; // second: a smaller step back is only the player catching up
const RESTART = 30; // seconds: from further on to the very start is the recording once more, not a part again

/** One learner at one recording. It is told the time as it plays and when it is moved. */
export class Replays {
  private last: number | null = null;
  private until = -1;
  private seen = 0;
  /** heardEnough: seconds until it is played at all. from: where the recording, or its part, begins. */
  constructor(private enough: () => number, private from: () => number) {}
  hear(t: number): { played: boolean; cells: number[] } {
    const was = this.last ?? t, step = t - was, before = this.seen;
    this.last = t;
    if (step <= -BACK) { this.until = t <= this.from() + 0.5 && was - t > RESTART ? -1 : Math.max(this.until, was); return { played: false, cells: [] }; }
    if (step <= 0 || step > 1.5) return { played: false, cells: [] };
    this.seen += step;
    // A cell is heard when its middle is.
    const mid = (k: number) => (k + 0.5) * CELL, cells: number[] = [];
    if (this.until > 0) for (let k = Math.floor(was / CELL); k <= Math.floor(t / CELL); k++) if (mid(k) > was && mid(k) <= t && mid(k) < this.until) cells.push(k);
    if (t >= this.until) this.until = -1;
    return { played: before < this.enough() && this.seen >= this.enough(), cells };
  }
  /** Moved by something that isn’t the learner going back. */
  skip() { this.last = null; this.until = -1; }
}

export type Replayed = { a: number; b: number; text: string; n: number };
/** The parts played again by most learners, at most three, in that order. all: how many learners played the recording. */
export function replayedMost(sentences: readonly Sentence[], cells: Record<string, number>, all: number): Replayed[] {
  if (all < FEWEST) return [];
  const n = (k: number) => Math.min(all, Number(cells[k]) || 0);
  const parts = sentences.length
    ? sentences.map((s) => {
      // The cells with their middle in the sentence; a very short one has the cell it is in.
      const mine: number[] = [];
      for (let k = Math.floor(s.a / CELL); (k + 0.5) * CELL < s.b && mine.length < 60; k++) if ((k + 0.5) * CELL >= s.a) mine.push(k);
      if (!mine.length) mine.push(Math.floor((s.a + Math.min(s.b, s.a + CELL)) / 2 / CELL));
      return { a: s.a, b: s.b, text: s.text, n: Math.max(...mine.map(n)) };
    })
    : [...new Set(Object.keys(cells).map((k) => Math.floor(Number(k) / 3)))].filter(Number.isFinite).map((g) => ({ a: g * 3 * CELL, b: (g + 1) * 3 * CELL, text: '', n: Math.max(n(g * 3), n(g * 3 + 1), n(g * 3 + 2)) }));
  return parts.filter((p) => p.n > 0).sort((x, y) => y.n - x.n || x.a - y.a).slice(0, 3);
}
