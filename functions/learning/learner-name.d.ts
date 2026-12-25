export function looseName(value: unknown): string;
export function plainName(value: unknown): string;
export function learnerNamed<T extends { name: string }>(roster: T[], name: string): T | null;
