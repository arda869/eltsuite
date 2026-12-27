export type VoiceAccent = 'en-GB' | 'en-US' | 'en-AU';
/** One thing to say. pos, ipa and sentence show which of two pronunciations is meant; against: the other half of a pair. */
export type ToSay = { text: string; accent?: string; voice?: number; pos?: string; ipa?: string; sentence?: string; stress?: number; way?: number; against?: string[]; passing?: boolean };
export type SayItem = { text: string; accent: VoiceAccent; voice: number; way?: number; sentence?: string; against?: string[]; passing?: true };
export const PIECE: number;
export const ACCENTS: VoiceAccent[];
export const VOICE_COUNT: number;
export function accentOf(value: unknown): VoiceAccent;
export function sayable(value: unknown): string;
export function sayItem(raw: ToSay | null | undefined): SayItem | null;
export function itemKey(item: SayItem): string;
export function pieces(value: string, most?: number, first?: number): string[];
export function plainIpa(value: unknown): string;
export function waysToSay(text: string): { as: string; uk: string; us: string; like: string; heard?: string[] }[] | null;
export function distance(a: string, b: string): number;
