export function isNoise(text: string): boolean;
export function breaksOff(text: string): boolean;
export type Fact = { word: string; at: number; end: number; i: number; kind: 'number' | 'name' | 'answer'; key: string };
export function factsIn(text: string, keep?: string[]): Fact[];
export function guessSeconds(text: string): number;
export function weakForms(text: string): string;
export function sameFillers(text: string): string;
export function sameSpoken(script: string, heard: string): boolean;
