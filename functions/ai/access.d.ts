type Of = { plan?: string; org?: string | null } | null | undefined;
export type AiGrant = { enabled?: boolean; from?: 'plan' | 'hand' };
export const AI_PLANS: string[];
export function planGivesAi(account: Of): boolean;
export function aiByHand(grant: AiGrant | null | undefined): boolean | null;
export function hasAi(grant: AiGrant | null | undefined, account: Of): boolean;
export function aiGrant(enabled: boolean, account: Of): { enabled: boolean; from: 'plan' | 'hand' };
export function aiWithPlan(grant: AiGrant | null | undefined, plan: string): { enabled: true; from: 'plan' } | null;
