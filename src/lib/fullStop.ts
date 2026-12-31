/** The mark that ends a sentence after some words: none when they end with one of their own (“it rains.”, “Really?”). */
export const endMark = (s: string) => (/[.!?…][”"’')\]]*\s*$/.test(s) ? '' : '.');
/** Words in curly quotes that end a sentence: “it rains”. but “it rains.” */
export const quotedEnd = (s: string) => `“${s}”${endMark(s)}`;
