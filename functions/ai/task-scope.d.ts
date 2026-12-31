type Tasks = { title: string }[];
export type Move = { join: number } | { split: [number, number] };
export const MOST_MADE: number;
export const MOST_IMPORTED: number;
export function canJoin(first: unknown, second: unknown): boolean;
export function canSplit(task: unknown, part: number): boolean;
export function joinInList<T extends Tasks[number]>(tasks: T[], at: number): T[];
export function splitInList<T extends Tasks[number]>(tasks: T[], at: number, part: number): T[];
