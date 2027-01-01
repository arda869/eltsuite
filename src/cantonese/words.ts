import { splitOf } from '../../functions/cantonese/jyutping.js';
import type { Verdict } from './say';
import type { Sign } from './melody';
import { TONE_WORDS } from './ToneMark';

// What the page says about a syllable, in words: one place for the signs, the line under the picture, the log and the figures.

export const SIGN_WORDS: Record<Sign, string> = { high: 'Too high', low: 'Too low', rise: 'Should rise', fall: 'Should fall', level: 'Keep it level' };
/** Sounds made the same way, but for a puff of air. */
const PUFF: Record<string, string> = { p: 'b', t: 'd', k: 'g', c: 'z', kw: 'gw' };
type Heard = { as?: string; part?: string; missing?: boolean };

/** What was different in the sound of a syllable, in one plain sentence. */
export function soundWords(syllable: string, { as, part, missing }: Heard): string {
  const want = splitOf(syllable), got = as ? splitOf(as) : null, heard = as ? `Sounded like ${as}.` : 'The sound was different.';
  if (!want) return heard;
  if (missing && part === 'end') return `The end -${want.end} is missing.`;
  if (missing && part === 'start') return `The start ${want.start}- is missing.`;
  if (!got) return heard;
  const long = (v: string) => /^aa/.test(v);
  if (part === 'vowel' && long(want.vowel) !== long(got.vowel) && want.vowel.replace('aa', 'a') === got.vowel.replace('aa', 'a')) return long(want.vowel) ? 'Long aa, not a.' : 'Short a, not aa.';
  if (part === 'vowel') return `${heard} The vowel is ${want.vowel}, not ${got.vowel}.`;
  if (part === 'end') return want.end ? (got.end ? `The end is -${want.end}, not -${got.end}.` : `The end -${want.end} is missing.`) : `${heard} There is no -${got.end} at the end.`;
  if (part === 'start' && PUFF[want.start] === got.start) return `${heard} ${want.start}- has a puff of air.`;
  if (part === 'start' && PUFF[got.start] === want.start) return `${heard} ${want.start}- has no puff of air.`;
  return heard;
}
/** The same in two words, under the syllable. */
export const soundSign = (syllable: string, v: Verdict['sound']) => { const w = splitOf(syllable); return v.missing && w ? (v.part === 'end' ? `No -${w.end}` : `No ${w.start}-`) : v.as ? `Like ${v.as.replace(/[1-6]$/, '')}` : 'Different'; };
export const toneWords = (tone: number, v: Verdict['tone']) => `Tone ${tone} ${/^(rises|falls)/.test(TONE_WORDS[tone]) ? '' : 'is '}${TONE_WORDS[tone]}. Yours ${({ high: 'was too high', low: 'was too low', rise: 'didn’t rise', fall: 'didn’t fall', level: 'didn’t stay level' } as Record<Sign, string>)[v.sign!]}${v.as ? `, more like tone ${v.as}` : ''}.`;
/** What to work on in a syllable: “the end of”, “the tone of”. Nothing when all of it came through or we can't tell. */
export const tryWhat = (v: Verdict) => (v.missing ? 'all' : v.tone.kind === 'off' && v.sound.kind === 'off' ? 'all' : v.tone.kind === 'off' ? 'tone' : v.sound.kind === 'off' ? (v.sound.part && v.sound.part !== 'all' ? v.sound.part : 'sound') : null);
