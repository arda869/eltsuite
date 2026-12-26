import type { TaskCheck } from '../../functions/ai/task-check.js';
import type { AreaUses } from '../../functions/ai/feedback-check.js';
import type { FeedbackChoice } from '../../functions/ai/feedback-choice.js';
export type SpeakingConfig = { /** What learners get back. An older conversation has none, and keeps the focus below. */ feedback?: FeedbackChoice | null; id: string; contextSeeded?: boolean; contextApplied?: boolean; feedbackMode?: 'lesson' | 'task' | 'learner'; focusOptions?: string[]; lessonId?: string; title: string; scenario: string; focus: string; learnerRole: string; partnerRole: string; level: string; seconds: number };
export type SpeakingTurn = { role: 'learner' | 'partner'; text: string; at: number };
/** Feedback as the teacher chose it: a mark is an estimate until the teacher has looked. */
export type ChoiceFeedback = FeedbackChoice & { well: string; quotes: string[]; fix: { said: string; better: string; why?: string } | null; next: string; /** The sentence about the task, as the teacher sent it. */ tip?: string; crit?: Record<string, number | null>; why?: Record<string, string>; /** Whether the situation was dealt with. Feedback from before this was checked has none. */ task?: TaskCheck; /** Certain areas: every use that was found. */ checked?: AreaUses[] };
export type OldFeedback = { focusFeedback: string; evidence: string[]; communication: string; nextStep: string; retryPrompt: string };
export type SpeakingFeedback = OldFeedback | ChoiceFeedback;
export type SpeakingSession = { id: string; uid: string; name: string; status: string; startedAt: number; deadline: number; updatedAt: number; turns: SpeakingTurn[]; help?: boolean; preview?: boolean; config?: SpeakingConfig; feedback?: SpeakingFeedback; /** What the teacher marked or changed. */ teacherCrit?: Record<string, number | null>; feedbackState?: string; /** The teacher who checked the feedback. Feedback from before that was asked for has none. */ checkedBy?: string };
/** The learner said nothing (the server says the same, functions/speaking/contract.js): there is no feedback to wait for. */
export const saidNothing = (turns?: SpeakingTurn[]) => !(turns ?? []).some((t) => t.role === 'learner' && t.text.trim());
