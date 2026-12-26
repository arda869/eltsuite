export type Placed = { start: number; end: number; quote: string };
export function placeOf(text: string, quote: string, used?: { start: number; end: number }[]): Placed | null;
export function givesAMark(words: string): boolean;
export function quotesHold(words: string, text: string): boolean;
export type AreaUses = { area: string; uses: { quote: string; right: boolean; better: string; why: string }[] };
