export const VOICE_LONGEST: number;
export const VOICE_A_DAY: number;
export type Timed = { w: string[]; t: number[] };
export function fromWords(words: { text: string; start: number; end: number; type?: string }[], secs: number): Timed;
export function fromSegments(segments: { text: string; start: number; end: number }[], secs: number): Timed;
export function wordAt(t: number[], time: number): number;
export function mp3Seconds(bytes: Uint8Array): number;
