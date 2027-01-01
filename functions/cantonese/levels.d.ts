export const LEVELS: string[];
export function levelOf(progress: { box: number; seen: number } | undefined): 0 | 1 | 2 | 3;
export type Did = 'opened' | 'listened' | 'said' | 'flashcard-say' | 'flashcard-understand' | 'flashcard-read' | 'choice' | 'match' | 'listened-slowly' | 'listened-back' | 'visit' | 'session';
export const DID: Record<Did, string>;
export function didWords(event: { did: string }): string;
