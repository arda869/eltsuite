import type { FeedbackChoice } from './feedback-choice.js';
import type { AreaUses, Placed } from './feedback-check.js';
import type { TaskCheck } from './task-check.js';
export const TICK: '✓';
/** Codes on the learner's own words. `fix` is for the teacher; the learner reads the code and `why`. */
export type WritingMark = Placed & { id: string; codes: string[]; fix: string; why: string };
export type WritingDraft = FeedbackChoice & { text: string; well: string; next: string; tip: string | null; task: TaskCheck; checked?: AreaUses[]; marks: WritingMark[]; /** Noticed, and not sent to the learner. */ rest: (Placed & { fix: string; why: string; code?: string })[]; forTeacher: string; first?: Record<string, number | null>; crit?: Record<string, number | null>; why?: Record<string, string>; proof?: Record<string, string> };
export function checkDraft(value: unknown, given: { text: string; minWords: number | null; choice: FeedbackChoice; codes: { code: string; meaning: string }[]; full?: unknown }): WritingDraft;
export function draftSchema(choice: FeedbackChoice, codes: { code: string }[]): unknown;
