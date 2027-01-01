import type { ChartFigure, Figure, MapFigure } from '../figures/figures';
import { newSay, sayMissing, sayOf, type SayAttrs } from '../pronunciation/model';
import { cleanFeedback, feedbackMissing, newFeedback, type FeedbackChoice } from '../../functions/ai/feedback-choice.js';

// The extra tools' files: a map, a chart, a situation to talk about with an AI partner, a writing task and a pronunciation practice. Each is a
// file in My Files. Its content is in one field, `tool`, and a lesson always gets a copy of it.

export type ToolKind = 'map' | 'chart' | 'talk' | 'write' | 'say';
export const TOOL_KINDS: ToolKind[] = ['write', 'map', 'chart', 'talk', 'say'];
export const isTool = (k: unknown): k is ToolKind => TOOL_KINDS.includes(k as ToolKind);

export type TalkContent = { /** What learners get back. */ feedback: FeedbackChoice; scenario: string; learnerRole: string; partnerRole: string; level: string; seconds: number; /** Learners read the words while they talk. */ bubbles?: boolean; /** Who they talk to. */ partner?: string };
export type WriteContent = { /** What learners get back. */ feedback: FeedbackChoice; prompt: string; minWords: number | null; level: string; /** “media:<id>” kept with the file, or a web address. */ picture?: string; pictureAlt?: string; pictureCredit?: string; figure?: Figure };
export type ToolContent = { figure?: Figure; talk?: TalkContent; write?: WriteContent; say?: Omit<SayAttrs, 'id'> };
/** A lesson that has a copy of this file. */
export type UsedIn = { classId: string; className: string; itemId: string; lesson: string; taskId: string; nodeId: string; at: number };

/** The kinds that AI Language Feedback makes: learners write, talk with an AI partner, or record words and sentences. */
export type FeedbackKind = 'write' | 'talk' | 'say';
export const isFeedback = (k: unknown): k is FeedbackKind => k === 'write' || k === 'talk' || k === 'say';
/** What each is called inside the app: exactly the words teachers choose from there. */
export const FEEDBACK_WORD: Record<FeedbackKind, string> = { write: 'Writing', talk: 'Speaking · Conversation', say: 'Speaking · Pronunciation' };

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const TALK_SECONDS = [60, 120, 180, 240, 300];

export const newTalk = (): TalkContent => ({ feedback: newFeedback(), scenario: '', learnerRole: '', partnerRole: '', level: 'B1', seconds: 180 });
export const newWrite = (): WriteContent => ({ feedback: newFeedback(), prompt: '', minWords: 100, level: 'B1' });
/** Whatever was kept, made whole. */
export const talkOf = (t?: ToolContent | null): TalkContent => ({ ...newTalk(), ...t?.talk, feedback: cleanFeedback(t?.talk?.feedback) ?? newFeedback() });
export const writeOf = (t?: ToolContent | null): WriteContent => ({ ...newWrite(), ...t?.write, feedback: cleanFeedback(t?.write?.feedback) ?? newFeedback() });
export const sayIn = (t?: ToolContent | null): SayAttrs => (t?.say ? sayOf(t.say) : { ...newSay(), id: '' });
/** A pronunciation practice on the same situation: learners talk about it after they record. */
export const sayFromTalk = (t: TalkContent): Omit<SayAttrs, 'id'> => ({ ...newSay(), level: t.level === 'C2' ? 'C1' : t.level, talk: t.scenario.replace(/\s+/g, ' ').trim().slice(0, 200) });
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

/** A file its teacher hasn't named yet: “Untitled chart”, “Untitled chart (2)” (src/lib/sharedDocs.ts). */
export const noName = (title: string) => /^Untitled (map|chart|conversation|writing task|pronunciation practice)( \(\d+\))?$/.test(title.trim());
/** The start of what a teacher wrote: its first sentence, cut at a word when it is long. */
const firstWords = (t: string) => {
  const s = (t.trim().split(/\n|(?<=[.!?…])\s/)[0] ?? '').replace(/\s+/g, ' ').replace(/\.$/, '').trim();
  return s.length <= 60 ? s : s.slice(0, 60).replace(/\s+\S*$/, '').replace(/[,;:]$/, '') + '…';
};
/** The title a file has inside it, or its first words; '' when there is nothing yet. */
export function ownName(kind: ToolKind, t?: ToolContent | null): string {
  if (kind === 'map' || kind === 'chart') { const own = (t?.figure?.title ?? '').replace(/\s+/g, ' ').trim(); return own === 'New map' ? '' : own.slice(0, 120); }
  if (kind === 'talk') return firstWords(talkOf(t).scenario);
  if (kind === 'write') return firstWords(writeOf(t).prompt);
  const a = sayIn(t);
  return (noName(a.title) ? '' : a.title.trim()) || firstWords(a.text);
}
/** What it is called where learners read it: the teacher's name for it, or while it has none, its own. */
export const shownName = (title: string, kind: ToolKind, t?: ToolContent | null) => (noName(title) && ownName(kind, t)) || title;

/** Where a file is used, newest first: “Demo class, Directions”. */
export const usesOf = (used?: Record<string, UsedIn>) => Object.values(used ?? {}).sort((a, b) => b.at - a.at);
export function usedLine(used?: Record<string, UsedIn>): string {
  const all = usesOf(used);
  if (!all.length) return 'Not in a lesson yet';
  const rest = all.length - 1;
  return `${all[0].className}, ${all[0].lesson}${rest ? ` and ${rest} more` : ''}`;
}

export const TOOL: Record<ToolKind, { app: 'feedback' | 'files'; name: string; to: string; thing: string }> = {
  write: { app: 'feedback', name: 'AI Language Feedback', to: '/language-feedback', thing: 'writing task' },
  // Maps and charts are made in a lesson. One kept as a file, from when they had apps, still opens and can go in a lesson.
  map: { app: 'files', name: 'My Files', to: '/my-files', thing: 'map' },
  chart: { app: 'files', name: 'My Files', to: '/my-files', thing: 'chart' },
  talk: { app: 'feedback', name: 'AI Language Feedback', to: '/language-feedback', thing: 'conversation' },
  say: { app: 'feedback', name: 'AI Language Feedback', to: '/language-feedback', thing: 'pronunciation practice' },
};

/** What can stand beside a class's lessons, on its own: the things that are for learners to do and need no lesson around them. */
const ALONE_KINDS = ['flash', 'write', 'talk', 'say', 'minigame', 'doc', 'pdf', 'recording', 'video', 'survey'];
/** Whether it can stand on its own in a class, so its button is “Add to a class”. */
export const standsAlone = (kind: unknown) => ALONE_KINDS.includes(kind as string);
export const addName = (kind: unknown) => (standsAlone(kind) ? 'Add to a class' : 'Add to a lesson');
/** A game for groups can only be in a lesson (`playsAlone`). */
export const NEEDS_LESSON = (game: string) => `${game} is for groups. Add it in a lesson.`;
/** The class it was made for, from that class's Add menu: chosen already. */
export type Into = { classId: string; topicId: string; at: string; /** The file is new, and is made ready before it goes in the class: its page says that it isn’t there yet. `done` when it is. */ fresh?: { done: () => void } };
/** The address of a file that is to go in a class: its Add to a class is open, with this class, topic and date. */
export const addAddress = (id: string, at: { classId: string; topicId?: string | null; due?: number | null }, fresh = false) => `/doc/${id}?${new URLSearchParams({ for: at.classId, ...(at.topicId ? { topic: at.topicId } : {}), ...(at.due ? { due: String(at.due) } : {}), ...(fresh ? { fresh: '1' } : { add: '1' }) })}`;

/** Areas to comment on, offered first. The last choice is always the teacher's own words. */
export const AREAS = {
  write: ['Linking words', 'Paragraphs', 'Past tenses', 'Articles', 'Giving reasons'],
  talk: ['Present perfect', 'Asking questions', 'Giving examples', 'Polite language', 'Keeping the conversation going'],
};
