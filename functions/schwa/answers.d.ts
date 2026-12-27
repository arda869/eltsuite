export type Answer = { id: string; q: string; keys: string; a: string; show: string[] };
export const ANSWERS: Answer[];
export const answerOf: (id: string) => Answer | null;
