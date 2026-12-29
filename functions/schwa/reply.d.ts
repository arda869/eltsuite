import type { Known } from './match.js';
export type Reply = { kind: 'answer'; id: string } | { kind: 'write'; text: string; uses: string[]; id: string } | { kind: 'unsure' | 'off'; near: string[] };
export type Last = { question: string; ids: string[] };
export const lastOf: (data: unknown, clean: (q: string) => string) => Last | null;
export const factsFor: (question: string, last: Last | null, more?: { week?: boolean }) => Known[];
export const checkReply: (value: unknown, sent: Known[]) => Reply;
export const mayShow: (text: string) => boolean;
