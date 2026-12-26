export type Teaching = { code: string; char: string; id: string; name: string; short: string[]; words: string[]; staff: boolean };
export const TEACHING: Teaching[];
export function ownEmoji(char: string): Teaching | undefined;
export function inWords<T>(text: T): T;
export function allInWords<T>(data: T): T;
export function spoken(text: string): string;
