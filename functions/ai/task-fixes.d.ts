export type Fix = { path: string; find: string; put: string; why: string };
export function applyFixes<T extends { title: string; instructions: string; content: unknown }>(task: T, fixes: Fix[]): { title: string; instructions: string; content: T['content'] };
export function placeOf(words: string, find: string): number;
