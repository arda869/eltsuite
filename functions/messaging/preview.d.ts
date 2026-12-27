export function withoutAddress(text: unknown): string;
export function saidIn(m?: { text?: string; file?: { title: string } | null; place?: { title: string } | null; share?: { title: string } | null; blocks?: number; voice?: { secs: number } | null } | null): string;
export function voiceLine(secs: number): string;
