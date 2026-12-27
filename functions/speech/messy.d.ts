import type { Begins } from './ways.js';
export type CalmLine = { speaker: string; text: string };
export type MessyLine = { speaker: string; text: string; begins: Begins; /** The calm line it comes from, counted from 0. */ from: number };
export function messyScript(calm: CalmLine[], keep?: string[]): MessyLine[];
export function checkMessy(calm: CalmLine[], messy: MessyLine[], keep?: string[]): string;
export function calmScript<T extends { text: string; begins?: Begins }>(lines: T[]): Omit<T, 'begins'>[];
