import type { Sound } from './sounds.js';
export type HeardChar = { char: string; readings: string[]; prob?: number; start?: number; end?: number };
export type HeardSyllable = { syllable: string; state: 'clear' | 'tone' | 'other' | 'missing'; heard?: string; as?: string; start?: number; end?: number; prob?: number; /** Whether the sounds match, whatever the tone (sounds.js). Not there for a syllable nobody heard. */ sound?: Sound };
export function heardChars(words: { text?: string; start?: number; end?: number; logprob?: number }[], readingsOf: (char: string) => string[]): HeardChar[];
export function compareHeard(phrase: { text: string; jyutping: string }, heard: HeardChar[]): HeardSyllable[];
