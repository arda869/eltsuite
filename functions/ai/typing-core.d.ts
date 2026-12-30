export const MOST_SENT: number;
export const MOST_WORDS: number;
export const FEWEST_WORDS: number;
export const TYPING_KINDS: string[];
export const TYPING_LEVELS: string[];
export function mayBeSent(before: string, names?: string[]): string;
export function topicFor(topic: string | undefined, names?: string[]): string;
export function typingInput(d: { text?: unknown; kind?: unknown; level?: unknown; topic?: unknown }): { text: string; writing: string; level?: string; topic?: string } | null;
export function fitNext(raw: unknown, text: string): string | null;
