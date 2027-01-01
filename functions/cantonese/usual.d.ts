export function checkJyutping(phrase: string, jyutping: string): { jyutping: string; issues: string[]; unsure: number[]; odd: { i: number; char: string; said: string; usual: string[] }[] };
export type NotePiece = { text: string; /** For Cantonese only: '' when nobody can tell how it is read. */ jyutping?: string };
export function notePieces(note: string, known?: (text: string) => string): NotePiece[];
export function checkNote(note: string): { note: string; issues: string[] };
