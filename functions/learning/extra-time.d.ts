export type ExtraTime = { percent: number; minutes?: undefined } | { minutes: number; percent?: undefined };
export const EXTRA_MAX: { percent: number; minutes: number };
export function cleanExtra(extra: { percent?: number | null; minutes?: number | null } | null | undefined): ExtraTime | null | undefined;
export function minutesFor(minutes: number | null | undefined, extra?: { percent?: number; minutes?: number } | null): number | null;
