// One take of several sentences, cut into its sentences at the silences between them. Pure.
// It only answers when it is certain: as many sentences as were asked for, each about as long as its words. Null
// means the take isn't clear enough, and the sentences are recorded one at a time instead (makeSpoken.ts).

const STEP = 0.01; // seconds

/** The loud and quiet of a sound, a hundred times a second. */
function levels(x: Float32Array, rate: number): number[] {
  const step = Math.max(1, Math.round(rate * STEP)), out: number[] = [];
  for (let i = 0; i < x.length; i += step) { let sum = 0; const end = Math.min(x.length, i + step); for (let j = i; j < end; j++) sum += x[j] * x[j]; out.push(Math.sqrt(sum / (end - i))); }
  return out;
}
/** Without the quiet before and after, as loud as the others. Empty when there is nothing to hear. */
export function trimSound(x: Float32Array, rate: number): Float32Array {
  const step = Math.max(1, Math.round(rate * STEP)), loud = levels(x, rate), most = Math.max(0, ...loud);
  if (most < 0.004) return new Float32Array(0);
  // A quiet last consonant is still part of the word.
  const heard = (v: number) => v > Math.max(0.0015, most * 0.02), first = loud.findIndex(heard), last = loud.length - 1 - [...loud].reverse().findIndex(heard);
  const out = x.slice(Math.max(0, first * step - Math.round(rate * 0.06)), Math.min(x.length, (last + 1) * step + Math.round(rate * 0.18)));
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  const by = Math.min(8, 0.89 / Math.max(0.01, peak));
  return out.map(v => v * by);
}
export function splitLines(x: Float32Array, rate: number, texts: readonly string[]): Float32Array[] | null {
  if (texts.length < 2) return texts.length ? [trimSound(x, rate)].filter(p => p.length) : [];
  const loud = levels(x, rate), most = Math.max(0, ...loud); if (most < 0.004) return null;
  const quiet = loud.map(v => v < Math.max(0.002, most * 0.03)), first = quiet.indexOf(false), last = quiet.lastIndexOf(false);
  const gaps: { from: number; to: number }[] = [];
  for (let i = first; i <= last; i++) { if (!quiet[i]) continue; let j = i; while (j <= last && quiet[j]) j++; gaps.push({ from: i, to: j }); i = j; }
  const long = (g: { from: number; to: number }) => (g.to - g.from) * STEP, byLength = [...gaps].sort((a, b) => long(b) - long(a));
  const cuts = byLength.slice(0, texts.length - 1), next = byLength[texts.length - 1];
  // The silences between sentences are plainly longer than any pause inside one.
  if (cuts.length < texts.length - 1 || long(cuts[cuts.length - 1]) < 0.28 || (next && long(cuts[cuts.length - 1]) < long(next) * 1.3)) return null;
  cuts.sort((a, b) => a.from - b.from);
  const step = Math.max(1, Math.round(rate * STEP)), starts = [first, ...cuts.map(g => g.to)], ends = [...cuts.map(g => g.from), last + 1];
  const letters = texts.map(t => t.length + 6), total = letters.reduce((a, b) => a + b, 0), time = ends.reduce((sum, e, n) => sum + e - starts[n], 0);
  if (ends.some((e, n) => { const share = ((e - starts[n]) / time) / (letters[n] / total); return share < 0.45 || share > 2.2; })) return null;
  const parts = starts.map((a, n) => trimSound(x.slice(Math.max(0, a * step - Math.round(rate * 0.08)), Math.min(x.length, ends[n] * step + Math.round(rate * 0.14))), rate));
  return parts.every(p => p.length) ? parts : null;
}
