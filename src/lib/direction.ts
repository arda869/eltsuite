const LETTER = /\p{L}/u, FROM_RIGHT = /[\u0590-\u08ff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}\ufb1d-\ufdff\ufe70-\ufefc]/u;
/** Whether the last line of these words is written from right to left, as the browser decides it: by its first letter. */
export const endsFromRight = (words: string) => FROM_RIGHT.test(LETTER.exec(words.trimEnd().split('\n').at(-1) ?? '')?.[0] ?? '');
