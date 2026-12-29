// How fine a game is drawn on a phone. The time each picture really takes is measured, and a phone that can't keep up gets a
// slightly lighter picture, one small step at a time, so that no step can be seen. The next game starts where the last one settled.

/** One step: how many dots the drawing has for each of the screen's own, and its shadows: 1 drawn for every picture, 2 for every
 * second one, 0 faded away. */
export type Step = { ratio: number; shadow: 0 | 1 | 2 };
export const DEEP: Step[] = [
  { ratio: 1.75, shadow: 1 }, { ratio: 1.6, shadow: 2 }, { ratio: 1.45, shadow: 2 }, { ratio: 1.3, shadow: 2 }, { ratio: 1.3, shadow: 0 }, { ratio: 1.15, shadow: 0 }, { ratio: 1, shadow: 0 }];
export const FLAT: Step[] = [{ ratio: 2, shadow: 0 }, { ratio: 1.6, shadow: 0 }, { ratio: 1.3, shadow: 0 }, { ratio: 1, shadow: 0 }];

/** Slower than 40 pictures a second is seen as a stumble in a game that moves. */
const SLOW = 1 / 40;
const settled = new Map<Step[], number>();

export class Pace {
  at: number;
  private gaps: number[] = []; private first = 8; private wait = 0; private sum = 0;
  constructor(private steps: Step[], from = settled.get(steps) ?? 0) { this.at = Math.min(from, steps.length - 1); }
  get step() { return this.steps[this.at]; }
  /** The seconds since the last picture. True: from now on it is drawn one step (or two) lighter. */
  frame(gap: number): boolean {
    if (this.at >= this.steps.length - 1) return false;
    // The first pictures after a start or a change are always slow: eight of them, or a second and a half on a phone that has not drawn so many.
    if (this.first-- > 0 && (this.wait += gap) < 1.5) return false; this.first = 0;
    this.gaps.push(gap); this.sum += gap;
    if (this.gaps.length < 24 && !(this.sum > 1.2 && this.gaps.length >= 5)) return false;
    // The slowest few are left out: a sound being read, a word being drawn.
    const all = [...this.gaps].sort((a, b) => a - b), most = all.slice(0, Math.ceil(all.length * 0.85)), mean = most.reduce((a, b) => a + b, 0) / most.length;
    this.gaps = []; this.sum = 0;
    // Steady at 30 a second: the phone is saving its battery, and a lighter picture would change nothing.
    if (mean <= SLOW || (mean > 0.031 && mean < 0.036 && most[most.length - 1] - most[0] < 0.004)) return false;
    this.at = Math.min(this.steps.length - 1, this.at + (mean > 1 / 15 ? 2 : 1)); this.first = 4; this.wait = 0.5; settled.set(this.steps, this.at);
    return true;
  }
}
