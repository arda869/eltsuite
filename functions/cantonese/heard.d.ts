export type HeardChar = { char: string; readings: string[]; start?: number; end?: number };
export type HeardSyllable = { syllable: string; state: 'clear' | 'tone' | 'other' | 'missing'; heard?: string; as?: string; start?: number; end?: number };
export function heardChars(words: { text?: string; start?: number; end?: number }[], readingsOf: (char: string) => string[]): HeardChar[];
export function compareHeard(phrase: { text: string; jyutping: string }, heard: HeardChar[]): HeardSyllable[];
