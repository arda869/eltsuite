export type TaskLength = { words: number; min: number; state: 'ok' | 'under' | 'short' };
export type TaskCheck = { parts: { asks: string; /** look: AI said it is there, and nothing in the text shows it. */ done: 'yes' | 'partly' | 'no' | 'look'; quote: string }[]; tip: string; length: TaskLength };
export const SHORT: number;
export function countWords(t: string): number;
export function lengthOf(text: string, min: unknown): TaskLength;
export function talkLength(turns: { role: string; text: string }[], seconds: number): TaskLength;
export function taskTip(task: TaskCheck | null | undefined, talk?: boolean): string;
export function shortNote(task: Pick<TaskCheck, 'length'> | null | undefined, talk?: boolean): string;
export function shortCap(max: number, task: Pick<TaskCheck, 'length'> | null | undefined): number;
