export type LiveEdit = { p: (string | number)[]; a?: string; v?: unknown; n?: number; d?: 1 };
export function changesBetween(before: unknown, after: unknown, path?: (string | number)[], out?: LiveEdit[]): LiveEdit[];
export function applyChanges<T>(value: T, changes: LiveEdit[]): T;
