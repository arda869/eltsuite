import type { SurveyForm } from './model.js';
export const TRIES: number; export const WAITS: 0; export const FAILED: 1; export const UNREAD: 2;
/** Where what was really written stands beside its translation; 0: waiting, 1: couldn't be translated, 2: AI may not read it. */
export type From = string | 0 | 1 | 2;
export const fromKey: (key: string) => string;
export const writtenKeys: (def: SurveyForm) => string[];
