import type { FeedbackChoice } from '../../functions/ai/feedback-choice.js';
export type SpeakingConfig = { /** What learners get back. An older conversation has none, and keeps the focus below. */ feedback?: FeedbackChoice | null; id: string; contextSeeded?: boolean; contextApplied?: boolean; feedbackMode?: 'lesson' | 'task' | 'learner'; focusOptions?: string[]; lessonId?: string; title: string; scenario: string; focus: string; learnerRole: string; partnerRole: string; level: string; seconds: number };
export type SpeakingTurn = { role: 'learner' | 'partner'; text: string; at: number };
/** Feedback as the teacher chose it: a mark is an estimate until the teacher has looked. */
export type ChoiceFeedback = FeedbackChoice & { well: string; quotes: string[]; fix: { said: string; better: string; why?: string } | null; next: string; crit?: Record<string, number | null>; why?: Record<string, string> };
export type OldFeedback = { focusFeedback: string; evidence: string[]; communication: string; nextStep: string; retryPrompt: string };
export type SpeakingFeedback = OldFeedback | ChoiceFeedback;
export type SpeakingSession = { id: string; uid: string; name: string; status: string; startedAt: number; deadline: number; updatedAt: number; turns: SpeakingTurn[]; help?: boolean; preview?: boolean; config?: SpeakingConfig; feedback?: SpeakingFeedback; /** What the teacher marked or changed. */ teacherCrit?: Record<string, number | null>; feedbackState?: string };
