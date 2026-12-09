export function taskQuestions(content: unknown): Map<string, {type?:string;attrs?:Record<string,unknown>;content?:unknown[]}>;
export function hasAnswer(key: unknown): boolean;
export function checkedKey(node: unknown, raw: unknown): Record<string,unknown>;
export const keyInstructions: string;
