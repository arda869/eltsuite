export type Mistake = { /** What kind it is: “Articles”, or a marking code’s meaning. */ label: string; /** The learner's words. */ quote: string; /** Put right. */ fix?: string; /** The sentence it is in. */ line?: string };
/** One piece of work: a text, a conversation or a recording. */
export type MistakeRow = { uid: string; name: string; mistakes: Mistake[] };
export type ClassMistake = { label: string; times: number; learners: number; who: { uid: string; name: string }[]; examples: { uid: string; name: string; quote: string; fix: string; line: string }[] };
export const MISTAKE_KINDS: string[];
export function classMistakes(rows: MistakeRow[], options?: { examples?: number; least?: number }): ClassMistake[];
export function lineOf(text: string, quote: string): string;
