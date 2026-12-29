import type { Answer } from './answers.js';
/** An entry for one thing in the app: `name` is what it is called there, `what` it is and `how` to get to it. */
export type Entry = Answer & { name: string; what: string; how: string; more: string };
export const KNOWN: Entry[];
export const COVERED: Set<string>;
export const entryOf: (id: string) => (Answer & Partial<Entry>) | null;
