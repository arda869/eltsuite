export const PARTNERS: { id: string; voice: string; name: string }[];
export function cleanPartner(id: unknown): string;
export function partnerOf(config?: { id?: string; partner?: string } | null): string;
export function voiceOf(config?: { partner?: string } | null): string;
