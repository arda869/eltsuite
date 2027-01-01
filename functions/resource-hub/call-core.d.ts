export const CALL_MS: number;
export function callKey(call?: { chatId?: string; sessionId?: string; code?: string }): string;
export function chatOrganiser(chat: unknown, now?: number): string;
export function isOn(at: unknown, ended: unknown, now?: number): boolean;
