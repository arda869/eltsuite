import type { HeardSyllable } from './heard.js';
export type Part = 'start' | 'vowel' | 'end' | 'all';
type Heard = { as: string; part: Part; missing?: true };
/** sure: two sources say so. also (with 'match'): said another way that people in Hong Kong use too. maybe (with 'unsure'): what one listener heard; never show it as a mistake. */
export type Sound = { result: 'match' | 'other' | 'unsure'; as?: string; part?: Part; missing?: true; sure?: true; also?: true; maybe?: Heard };
export const LIMITS: { low: number; high: number; sure: number };
export function partsApart(want: string, heard: string): { part: Part; missing?: true } | null;
export function soundOf(syllable: string, heard: HeardSyllable[], mark?: number): Sound;
export function withSounds(listeners: HeardSyllable[][], marks?: { i: number; score: number }[] | null): HeardSyllable[];
export function settle(sound: Sound | undefined, seen: 'start' | 'vowel' | 'end' | '' | undefined): Sound | undefined;
export function soundWords(h: { syllable: string; as?: string; part?: Part; missing?: boolean }): string;
export type Trial = { wrong: number | null; part: Part | null; heard: HeardSyllable[] };
export function trialSums(trials: Trial[]): { well: { syllables: number; calledWrong: number; unsure: number }; wrong: { tries: number; found: number; rightPart: number; missed: number; unsure: number } };
export function trialOf(trial: unknown, jyutping: string): { wrong: number | null; part: Part | null } | null;
