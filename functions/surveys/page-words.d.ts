export const PAGE_EN: Record<string, string>; export const PAGE_KEYS: string[]; export const KEPT_ENGLISH: string[];
export const pageLine: (key: string) => string;
export const fill: (line: string, more?: Record<string, string | number | undefined>) => string;
export const marksOf: (line: string) => string;
