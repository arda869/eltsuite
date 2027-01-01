import { splitOf } from '../../functions/cantonese/jyutping.js';
import type { Verdict } from './say';
import type { Sign } from './melody';
import { TONE_WORDS } from './ToneMark';

// What the page says about a syllable, in words: one place for the signs, the line under the picture, the log and the figures.

/** What a tone was, for the log and the figures. */
export const WAS_WORDS: Record<Sign, string> = { high: 'too high', low: 'too low', rise: 'should rise', fall: 'should fall', level: 'should stay level' };
type Tone = Verdict['tone'];
/** What to do about a tone, in two or three words under its syllable: its height comes first. */
export const signWords = ({ sign, begin }: Tone) => (sign === 'rise' && begin === 'high' ? 'Start lower' : { high: 'Go lower', low: 'Go higher', rise: 'Let it rise', fall: 'Let it fall', level: 'Keep level' }[sign ?? 'level']);
/** Which way the arrow beside it points. */
export const signArrow = ({ sign, begin }: Tone): Sign => (sign === 'rise' && begin === 'high' ? 'high' : sign ?? 'level');
/** The same as a whole sentence: where to start, and where to go from there. */
export function toneAdvice(tone: number, { sign, begin }: Tone): string {
  const go = { 2: 'rise', 5: 'rise a little', 4: 'let it fall' }[tone];
  if (tone === 4) return sign === 'low' ? 'Go a little higher, then let it fall.' : begin === 'high' || sign === 'high' ? 'Start lower, then let it fall.' : 'Start low, and let it fall to the bottom of your voice.';
  if (go) return begin === 'high' || sign === 'high' ? `Start lower, then ${go}.` : sign === 'low' ? `Go higher: ${go} at the end.` : `Start low, then ${go}.`;
  if (tone === 1) return sign === 'high' ? 'Go a little lower, and stay level.' : sign === 'low' ? 'Start higher, and stay there.' : 'Keep it high and level.';
  return sign === 'high' ? 'Go lower, and keep it level.' : sign === 'low' ? 'Go higher, and keep it level.' : 'Keep it level from start to end.';
}
/** “hou2”, or “the second hou2” when the phrase has it more than once. */
export function whichOne(syllables: string[], i: number) {
  const same = syllables.flatMap((s, k) => (s === syllables[i] ? [k] : []));
  return same.length < 2 ? syllables[i] : `the ${['first', 'second', 'third', 'fourth', 'fifth'][same.indexOf(i)] ?? 'last'} ${syllables[i]}`;
}
/** Sounds made the same way, but for a puff of air. */
const PUFF: Record<string, string> = { p: 'b', t: 'd', k: 'g', c: 'z', kw: 'gw' };
type Heard = { as?: string; part?: string; missing?: boolean };

/** What was different in the sound of a syllable, in one plain sentence. */
export function soundWords(syllable: string, { as, part, missing }: Heard): string {
  const want = splitOf(syllable), got = as ? splitOf(as) : null, heard = as ? `Sounded like ${as}.` : 'The sound was different.';
  if (!want) return heard;
  // -p, -t and -k are only a mouth that closes: nothing is let out, so a beginner hears nothing and leaves them out.
  const short = `Stop the sound short. Don’t let the ${want.end} out.`, stops = /^[ptk]$/.test(want.end);
  if (missing && part === 'end') return stops ? short : `The end -${want.end} is missing.`;
  if (missing && part === 'start') return `The start ${want.start}- is missing.`;
  if (!got) return heard;
  const long = (v: string) => /^aa/.test(v);
  if (part === 'vowel' && long(want.vowel) !== long(got.vowel) && want.vowel.replace('aa', 'a') === got.vowel.replace('aa', 'a')) return long(want.vowel) ? 'Long aa, not a.' : 'Short a, not aa.';
  if (part === 'vowel') return `${heard} The vowel is ${want.vowel}, not ${got.vowel}.`;
  if (part === 'end') return want.end ? (got.end ? `The end is -${want.end}, not -${got.end}.` : stops ? short : `The end -${want.end} is missing.`) : `${heard} There is no -${got.end} at the end.`;
  if (part === 'start' && PUFF[want.start] === got.start) return `${heard} ${want.start}- has a puff of air.`;
  if (part === 'start' && PUFF[got.start] === want.start) return `${heard} ${want.start}- has no puff of air.`;
  return heard;
}
/** The same in two words, under the syllable. */
export const soundSign = (syllable: string, v: Verdict['sound']) => { const w = splitOf(syllable); return v.missing && w ? (v.part === 'end' ? (/^[ptk]$/.test(w.end) ? 'Stop short' : `No -${w.end}`) : `No ${w.start}-`) : v.as ? `Like ${v.as.replace(/[1-6]$/, '')}` : 'Different'; };
export const toneWords = (tone: number, v: Verdict['tone']) => `Tone ${tone} ${/^(rises|falls)/.test(TONE_WORDS[tone]) ? '' : 'is '}${TONE_WORDS[tone]}. Yours ${({ high: 'was too high', low: 'was too low', rise: 'didn’t rise', fall: 'didn’t fall', level: 'didn’t stay level' } as Record<Sign, string>)[v.sign!]}${v.as ? `, more like tone ${v.as}` : ''}. ${toneAdvice(tone, v)}`;
const PARTS: Record<string, string> = { start: 'the start of', vowel: 'the vowel of', end: 'the end of' };
/** What to try next: one thing at a time, as a teacher would. before and after are the words round the syllable's name. */
export type Next = { kind: 'missing' | 'sound' | 'tone' | 'pause' | 'unsure' | 'good'; i?: number; before: string; after: string; advice?: string };
export function nextStep(syllables: string[], all: Verdict[], stops: number[]): Next {
  const find = (f: (v: Verdict) => boolean) => all.findIndex(f), tones = all.every((v) => v.tone.kind === 'clear'), sounds = all.every((v) => v.sound.kind === 'clear'), off = all.some((v) => v.tone.kind === 'off');
  const gone = find((v) => v.missing);
  if (gone >= 0) return { kind: 'missing', i: gone, before: 'We didn’t hear ', after: '.', advice: 'Say the whole phrase again.' };
  const sound = find((v) => v.sound.kind === 'off');
  if (sound >= 0) return { kind: 'sound', i: sound, before: `${tones ? 'The tones are clear. Now ' : off ? 'First, ' : 'Try '}${PARTS[all[sound].sound.part ?? ''] ?? 'the sound of'} `, after: '.', advice: soundWords(syllables[sound], all[sound].sound) };
  if (off) {
    const worst = all.map((v, i) => ({ i, by: v.tone.kind === 'off' ? v.tone.by ?? 0 : -1 })).sort((a, b) => b.by - a.by)[0].i;
    return { kind: 'tone', i: worst, before: sounds ? 'The sounds are clear. Now the tone of ' : 'Try the tone of ', after: '.', advice: toneAdvice(Number(syllables[worst].slice(-1)), all[worst].tone) };
  }
  // What we couldn't hear is no fault of the speaker's.
  const dim = all.flatMap((v, i) => (v.tone.kind === 'unsure' || v.sound.kind === 'unsure' ? [i] : []));
  if (stops.length && dim.length * 2 <= all.length) return { kind: 'pause', i: stops[0] + 1, before: 'You paused before ', after: '. Try it in one go.' };
  if (!dim.length) return { kind: 'good', before: 'The sounds and the tones all came through.', after: '' };
  if (all.every((v) => v.tone.kind === 'unsure' && v.sound.kind === 'unsure')) return { kind: 'unsure', before: 'We couldn’t tell this time. Try again a little closer to the microphone.', after: '' };
  if (tones && all.every((v) => v.sound.kind === 'unsure')) return { kind: 'good', before: 'The tones all came through.', after: '' };
  if (dim.length > 1) return { kind: 'unsure', before: 'We couldn’t hear all of it well. Say it once more, a little closer to the microphone.', after: '' };
  return { kind: 'unsure', i: dim[0], before: `We couldn’t hear the ${all[dim[0]].tone.kind === 'unsure' ? 'tone' : 'sound'} of `, after: ' well. Say it once more.' };
}
