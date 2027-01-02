import type { MiniItem } from './model';

const say = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** `next`, with every line that was in `was` at the place it had there: a line is the same when its word is, or else its clue.
 * New lines take the places that are free, then the end. Nothing is added or left out. */
export function inOrderOf(was: MiniItem[], next: MiniItem[]): MiniItem[] {
  const left = [...next], out: (MiniItem | null)[] = was.map(() => null);
  for (const side of ['w', 'c'] as const) was.forEach((o, i) => {
    if (out[i] || !say(o[side])) return;
    const at = left.findIndex((n) => say(n[side]) === say(o[side])); if (at >= 0) out[i] = left.splice(at, 1)[0];
  });
  return [...out.map((x) => x ?? left.shift() ?? null), ...left].filter((x): x is MiniItem => !!x);
}
