export function isLate(at: number, due: number | null | undefined): boolean;
export function stillLate(work: { late?: boolean; submittedAt?: number } | null | undefined, due: number | null | undefined): boolean;
