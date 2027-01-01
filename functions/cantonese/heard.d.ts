export type HeardChar = { char: string; readings: string[]; start?: number; end?: number };
/** Whether the sounds of a syllable came through, whatever its tone. part: which part was different. also: another way people in Hong Kong say it. */
export type HeardSound = { result: 'match' | 'other' | 'unsure'; as?: string; part?: 'start' | 'vowel' | 'end' | 'all'; missing?: boolean; also?: boolean };
export type HeardSyllable = { sound?: HeardSound; syllable: string; state: 'clear' | 'tone' | 'other' | 'missing'; heard?: string; as?: string; start?: number; end?: number };
export function heardChars(words: { text?: string; start?: number; end?: number }[], readingsOf: (char: string) => string[]): HeardChar[];
export function compareHeard(phrase: { text: string; jyutping: string }, heard: HeardChar[]): HeardSyllable[];
