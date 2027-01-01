import { partsOf } from '../../functions/cantonese/jyutping.js';
import { HOP, soundOf } from './pitch';
import type { Span } from './melody';

// The owner's syllables beside the voice's, by their sound alone and on the device. Two people never sound the same, so this
// can't say what was said. It sees two things: a syllable that should stop short (-p, -t, -k) and runs on, or a short vowel
// that is long (and the other way round); and a vowel nearer to another vowel of the same phrase than to its own. It is only
// used beside what a listener heard (settle in functions/cantonese/sounds.js), never as an answer. Free of browser code.

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const nucleus = (s: string) => /^(aa|yu|oe|eo|[aeiou]|m|ng)/.exec(partsOf(s)?.rime ?? '')?.[0] ?? '';
const stops = (s: string) => /[ptk]$/.test(partsOf(s)?.rime ?? '');
/** What the middle of a syllable sounds like, in eighteen bands. */
function middleOf(rows: Float32Array[], s: Span) {
  const from = Math.round((s.start + (s.end - s.start) * 0.35) / HOP), to = Math.max(from + 1, Math.round((s.start + (s.end - s.start) * 0.6) / HOP)), some = rows.slice(from, to);
  return some.length ? Array.from({ length: 18 }, (_, b) => some.reduce((n, r) => n + r[b], 0) / some.length) : null;
}
const far = (a: number[], b: number[]) => Math.sqrt(a.reduce((n, v, i) => n + (v - b[i]) ** 2, 0));

/** For each syllable: 'vowel' or 'end' where the owner's is clearly unlike the voice's, '' where it isn't, undefined when they can't be compared. */
export function likenessOf({ voice, mine, rate, syllables, voiceSpans, mineSpans }: { voice: Float32Array; mine: Float32Array; rate: number; syllables: string[]; voiceSpans: Span[]; mineSpans: Span[] }): ('vowel' | 'end' | '' | undefined)[] {
  const n = syllables.length;
  // With fewer than three syllables there is no pace to measure a long or a short one by.
  if (n < 3 || voiceSpans.length !== n || mineSpans.length !== n) return syllables.map(() => undefined);
  const long = (all: Span[]) => { const m = median(all.map((s) => s.end - s.start)) || 1; return all.map((s) => (s.end - s.start) / m); };
  const v = long(voiceSpans), o = long(mineSpans), a = soundOf(voice, rate), b = soundOf(mine, rate), his = voiceSpans.map((s) => middleOf(a, s)), my = mineSpans.map((s) => middleOf(b, s));
  return syllables.map((s, i) => {
    const more = Math.log2(Math.max(0.05, o[i]) / Math.max(0.05, v[i])), own = my[i], other = his[i];
    if (!own || !other) return undefined;
    if (stops(s) && more > 0.95) return 'end';
    if (/^a/.test(partsOf(s)!.rime) && !stops(s) && Math.abs(more) > 0.95) return 'vowel';
    const here = far(own, other), rest = his.flatMap((h, j) => (h && nucleus(syllables[j]) !== nucleus(s) ? [far(own, h)] : []));
    return rest.length && Math.min(...rest) < here * 0.6 ? 'vowel' : '';
  });
}
