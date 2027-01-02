// A part of a phrase: which syllables are chosen, where they are in a sound, and how they are cut out of it. Plain code, free of
// React (test/cantonese/piece.test.mjs).

/** The first and the last syllable, side by side with all between them. */
export type Part = [from: number, to: number];
export const partOf = (a: number, b: number): Part => [Math.min(a, b), Math.max(a, b)];
export const inPart = (p: Part | null, i: number) => !!p && i >= p[0] && i <= p[1];

/** A press on a syllable: the first chooses it, a second one everything between them. Inside what is chosen it lets go, and
 *  beside several it starts again with that one. */
export function pressed(was: Part | null, i: number): Part | null {
  if (!was) return [i, i];
  if (inPart(was, i)) return null;
  return was[0] === was[1] ? partOf(was[0], i) : [i, i];
}
/** As wide as it has to be to begin and end where the voice's syllables are known. */
export function widened([a, b]: Part, joined: number[] = []): Part {
  while (joined.includes(a)) a--;
  while (joined.includes(b + 1)) b++;
  return [a, b];
}

type Timed = { spans: { start: number; end: number }[]; heard: Float32Array; secs: number };
/** heard is always at this rate (measure.js). */
const RATE = 16000, STEP = 0.005;
/** The quietest moment from `a` to `b`, if it is clearly quieter than `t`. In a voice that runs on, `t` itself. */
function calmest(x: Float32Array, t: number, a: number, b: number) {
  const loud = (at: number) => { let s = 0, n = 0; for (let i = Math.max(0, Math.round((at - STEP) * RATE)); i < Math.min(x.length, Math.round((at + STEP) * RATE)); i++) { s += x[i] ** 2; n++; } return Math.sqrt(s / Math.max(1, n)); };
  let best = t, low = loud(t) * 0.7;
  for (let at = a; at <= b + 1e-6; at += STEP) { const v = loud(at); if (v < low) { low = v; best = at; } }
  return best;
}
/** Where syllables a to b are in a sound: from the calmest moment beside each edge, never past where the next one begins. */
export function pieceIn({ spans, heard, secs }: Timed, [a, b]: Part): { from: number; to: number } {
  const before = spans[a - 1], after = spans[b + 1];
  const from = before ? calmest(heard, spans[a].start, Math.max(before.start + 0.05, spans[a].start - 0.02), Math.min(spans[a].start + 0.025, spans[a].end - 0.03)) : Math.max(0, spans[a].start - 0.06);
  // What fades away after a syllable belongs to it, as long as nothing else has begun.
  const last = Math.min(secs, spans[b].end + 0.1), edge = after ? Math.min(last, after.start) : last, to = after ? calmest(heard, edge, Math.max(spans[b].start + 0.05, edge - 0.04), edge) : edge;
  return { from, to: Math.max(from + 0.03, to) };
}

/** In and out without a click: 8 ms in, 14 ms out. */
export function ends(x: Float32Array, rate: number) {
  const a = Math.min(x.length >> 1, Math.round(rate * 0.008)), b = Math.min(x.length >> 1, Math.round(rate * 0.014)), up = (i: number, n: number) => 0.5 - 0.5 * Math.cos((Math.PI * i) / n);
  for (let i = 0; i < a; i++) x[i] *= up(i, a);
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= up(i, b);
  return x;
}
export const cutOut = (x: Float32Array, rate: number, from: number, to: number) => ends(x.slice(Math.max(0, Math.round(from * rate)), Math.round(to * rate)), rate);
