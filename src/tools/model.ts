import type { ChartFigure, Figure, MapFigure } from '../figures/figures';
import { newSay, sayMissing, sayOf, type SayAttrs } from '../pronunciation/model';
import { cleanFeedback, feedbackMissing, newFeedback, type FeedbackChoice } from '../../functions/ai/feedback-choice.js';

// The extra tools' files: a map, a chart, a situation to talk about with an AI partner, a writing task and a pronunciation practice. Each is a
// file in My Files. Its content is in one field, `tool`, and a lesson always gets a copy of it.

export type ToolKind = 'map' | 'chart' | 'talk' | 'write' | 'say';
export const TOOL_KINDS: ToolKind[] = ['write', 'map', 'chart', 'talk', 'say'];
export const isTool = (k: unknown): k is ToolKind => TOOL_KINDS.includes(k as ToolKind);

export type TalkContent = { /** What learners get back. */ feedback: FeedbackChoice; scenario: string; learnerRole: string; partnerRole: string; level: string; seconds: number };
export type WriteContent = { /** What learners get back. */ feedback: FeedbackChoice; prompt: string; minWords: number | null; level: string; /** “media:<id>” kept with the file, or a web address. */ picture?: string; pictureAlt?: string; pictureCredit?: string; figure?: Figure };
export type ToolContent = { figure?: Figure; talk?: TalkContent; write?: WriteContent; say?: Omit<SayAttrs, 'id'> };
/** A lesson that has a copy of this file. */
export type UsedIn = { classId: string; className: string; itemId: string; lesson: string; taskId: string; nodeId: string; at: number };

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const TALK_SECONDS = [60, 120, 180, 240, 300];

export const newTalk = (): TalkContent => ({ feedback: newFeedback(), scenario: '', learnerRole: '', partnerRole: '', level: 'B1', seconds: 180 });
export const newWrite = (): WriteContent => ({ feedback: newFeedback(), prompt: '', minWords: 100, level: 'B1' });
/** Whatever was kept, made whole. */
export const talkOf = (t?: ToolContent | null): TalkContent => ({ ...newTalk(), ...t?.talk, feedback: cleanFeedback(t?.talk?.feedback) ?? newFeedback() });
export const writeOf = (t?: ToolContent | null): WriteContent => ({ ...newWrite(), ...t?.write, feedback: cleanFeedback(t?.write?.feedback) ?? newFeedback() });
export const sayIn = (t?: ToolContent | null): SayAttrs => (t?.say ? sayOf(t.say) : { ...newSay(), id: '' });
export const chartOf = (t?: ToolContent | null) => (t?.figure?.kind === 'chart' ? (t.figure as ChartFigure) : null);
export const mapOf = (t?: ToolContent | null) => (t?.figure?.kind === 'map' ? (t.figure as MapFigure) : null);

export function toolMissing(kind: ToolKind, t?: ToolContent | null): string {
  if (kind === 'talk') {
    const a = talkOf(t);
    return !a.scenario.trim() ? 'Write the situation first.' : !a.learnerRole.trim() || !a.partnerRole.trim() ? 'Say who the two people are first.' : feedbackMissing(a.feedback);
  }
  if (kind === 'say') return sayMissing(sayIn(t));
  if (kind === 'write') {
    const a = writeOf(t);
    return !a.prompt.trim() ? 'Write the task first.' : feedbackMissing(a.feedback);
  }
  return '';
}

/** Where a file is used, newest first: “Demo class, Directions”. */
export const usesOf = (used?: Record<string, UsedIn>) => Object.values(used ?? {}).sort((a, b) => b.at - a.at);
export function usedLine(used?: Record<string, UsedIn>): string {
  const all = usesOf(used);
  if (!all.length) return 'Not in a lesson yet';
  const rest = all.length - 1;
  return `${all[0].className}, ${all[0].lesson}${rest ? ` and ${rest} more` : ''}`;
}

export const TOOL: Record<ToolKind, { app: 'writing' | 'maps' | 'charts' | 'talks' | 'pronunciation'; name: string; to: string; thing: string }> = {
  write: { app: 'writing', name: 'Writing feedback', to: '/writing-feedback', thing: 'writing task' },
  map: { app: 'maps', name: 'Map maker', to: '/map-maker', thing: 'map' },
  chart: { app: 'charts', name: 'Chart maker', to: '/chart-maker', thing: 'chart' },
  talk: { app: 'talks', name: 'AI conversation', to: '/ai-conversation', thing: 'conversation' },
  say: { app: 'pronunciation', name: 'Pronunciation', to: '/pronunciation', thing: 'pronunciation practice' },
};

/** Areas to comment on, offered first. The last choice is always the teacher's own words. */
export const AREAS = {
  write: ['Linking words', 'Paragraphs', 'Past tenses', 'Articles', 'Giving reasons'],
  talk: ['Present perfect', 'Asking questions', 'Giving examples', 'Polite language', 'Keeping it going'],
};
