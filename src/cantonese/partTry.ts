import { pairUp, syllablesOf } from '../../functions/cantonese/jyutping.js';
import type { HeardSyllable } from '../../functions/cantonese/heard.js';
import { rangeIn } from './melody';
import { pieceIn, type Part } from './piece';
import { HOP } from './pitch';
import type { Phrase, Words } from './data';
import type { Said } from './say';
import type { Sound } from './sound';

// Saying only a part of a phrase: what is listened for, the piece of the voice it is compared with, and where the try goes in the
// whole phrase. Plain code, free of React (test/cantonese/part-try.test.mjs).

/** heard is always at this rate (measure.js). */
const RATE = 16000;
/** A part of a phrase as words of their own, to be listened for alone. Null when its characters can't be told from the others. */
export function partWords(p: Phrase, [a, b]: Part): Words | null {
  const { pieces, fits } = pairUp(p.text, p.jyutping), text = pieces.filter((x) => x.han && x.at! >= a && x.at! <= b).map((x) => x.text).join('');
  return fits && text ? { ...p, text, jyutping: syllablesOf(p.jyutping).slice(a, b + 1).join(' '), other: true } : null;
}
/** The same part of the voice, cut out at its real times. Null when we don't know where it is. */
export function partVoice(voice: Sound, syllables: string[], [a, b]: Part): Sound | null {
  if (!voice.known || voice.spans.length !== syllables.length || b <= a || !voice.spans[b]) return null;
  const { from, to } = pieceIn(voice, [a, b]), cut = (x: Float32Array, rate: number) => x.slice(Math.round(from * rate), Math.round(to * rate)), f = Math.round(from / HOP), g = Math.round(to / HOP), partOf = rangeIn(voice.heard, RATE, syllables, voice.spans);
  if (!partOf) return null;
  return { samples: cut(voice.samples, voice.rate), rate: voice.rate, heard: cut(voice.heard, RATE), secs: to - from, loud: voice.loud.slice(f, g), curve: voice.curve.slice(f, g), spans: voice.spans.slice(a, b + 1).map((s) => ({ start: Math.max(0, s.start - from), end: Math.min(to, s.end) - from })), known: true, joined: (voice.joined ?? []).filter((i) => i > a && i <= b).map((i) => i - a), partOf };
}
/** A try at a part, in its place in the whole phrase, to draw and to play. Nothing is known or said about the other syllables. */
export function placed(said: Said, [a, b]: Part, syllables: string[]): Said {
  const { melody: m } = said, spans = m.mine.spans, one = Math.max(0, spans[0].start - 0.06), end = Math.min(said.sound.secs, spans.at(-1)!.end + 0.1), all = <T,>(list: T[], other: (i: number) => T) => syllables.map((_, i) => (i >= a && i <= b ? list[i - a] : other(i)));
  // The others have no length, and lie where the part begins and ends, so it is cut out there with room to fade.
  const wide = all(spans, (i) => (i < a ? { start: one, end: one } : { start: end, end }));
  return {
    ...said, part: [a, b], sound: { ...said.sound, spans: wide }, heard: said.heard && all<HeardSyllable | undefined>(said.heard, () => undefined) as HeardSyllable[],
    melody: {
      ...m, mine: { ...m.mine, spans: wide }, stops: m.stops.map((i) => i + a), found: all(m.found, () => false),
      tones: all(m.tones, (i) => ({ syllable: syllables[i], tone: 0, verdict: 'unsure' as const, start: 0, end: 0 })),
    },
  };
}
/** Whether a try says anything about this syllable. */
export const about = (said: Said, i: number) => !said.part || (i >= said.part[0] && i <= said.part[1]);
