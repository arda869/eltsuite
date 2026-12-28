import type { JSONContent } from '@tiptap/react';
import { cleanFeedback, newFeedback, type FeedbackChoice } from '../../functions/ai/feedback-choice.js';
import { CARDS, chosenWords, cleanPractice, kindOf, type Practice } from '../../functions/pronunciation/areas.js';
import type { KeptSounds } from '../../functions/pronunciation/ipa.js';
import type { SentFile } from '../lib/uploads';

// A pronunciation practice as it is kept in a lesson (the `pronunciation` item) and in a file of its own, and what goes to
// and fro between a learner and their teacher. No app or database here.

/** An example of one word, or of the whole sentence (`word` is ''): a sound kept in the class, and whose voice it is. */
export type SaySound = { word: string; media: string; /** “Marin”, or the teacher’s own name. */ voice: string; /** Where the voice is from, only when the voice service says so itself. */ from?: string; own?: boolean };
export type SayPair = { a: string; b: string };
/** What the item keeps. Pairs are objects, as a list can’t hold lists where lessons are kept. */
export type SayAttrs = { id: string; title: string; pairs: SayPair[]; text: string; main: string; stress: Record<string, number>; say: Record<string, string>; talk: string; questions: string[]; language: string; level: string; sounds: SaySound[]; feedback: FeedbackChoice };

/** One recording a learner sent. */
export type SentTry = SentFile & { at?: number; secs?: number };
export type SayAnswer = { files: SentTry[] };
export type SayTime = { w: string; s: number; e: number };
/** What the teacher sent back for one recording. */
export type SayBack = { file: string; at: number; clear: string; work: { text: string; words: string[]; area?: string }[]; heard?: string; /** For a mark: each chosen word, clear or not yet. */ words?: { word: string; ok: boolean }[]; times?: SayTime[]; /** The teacher asked for a new recording. */ again?: boolean };

/** A suggestion as the server keeps it for the teacher (functions/pronunciation/index.js). */
export type Suggested = {
  status: 'pending' | 'failed' | 'ready'; at: number; /** It couldn't be heard well, so nothing is suggested. */ poor?: string; clear?: { id: string; words: string[]; text: string; unproven?: boolean } | null;
  work?: { id: string; area: string; words: string[]; unsure: boolean; text: string }[]; alone?: { kind: string; word: string; what: string; why: string }[];
  words?: { word: string; ok: boolean | null }[]; heard?: string; times?: SayTime[]; /** For IPA, for the teacher (functions/pronunciation/ipa.js). */ sounds?: KeptSounds;
};

const words = (v: unknown): SaySound[] => (Array.isArray(v) ? v : []).filter((s): s is SaySound => !!s && typeof s.media === 'string' && !!s.media && typeof s.word === 'string').map((s) => ({ word: s.word, media: s.media, voice: String(s.voice ?? ''), ...(s.from ? { from: String(s.from) } : {}), ...(s.own ? { own: true } : {}) }));
const feedbackOf = (v: unknown): FeedbackChoice => { const f = cleanFeedback(v) ?? newFeedback(); return { ...f, kind: kindOf(f) }; };
/** Whatever was kept, made whole. */
export function sayOf(a: Partial<SayAttrs> | Record<string, unknown> | null | undefined): SayAttrs {
  const p = cleanPractice(a), v = (a ?? {}) as Partial<SayAttrs>;
  return { ...p, id: String(v.id ?? ''), title: String(v.title ?? '').slice(0, 120), pairs: p.pairs.map(([x, y]) => ({ a: x, b: y })), sounds: words(v.sounds), feedback: feedbackOf(v.feedback) };
}
/** The same while the teacher writes: their words as they typed them, so a space stays until the next word and two new boxes stay until they are filled. */
export function sayTyped(a: Partial<SayAttrs> | Record<string, unknown> | null | undefined): SayAttrs {
  const v = (a ?? {}) as Partial<SayAttrs>, said = (x: unknown) => String(x ?? '');
  return { ...sayOf(a), title: said(v.title), text: said(v.text), talk: said(v.talk), pairs: (Array.isArray(v.pairs) ? v.pairs : []).map((p) => ({ a: said(p?.a), b: said(p?.b) })) };
}
export const practiceOf = (a: SayAttrs): Practice => cleanPractice(a);
/** A practice from one of the starting cards, or an empty one. */
export function newSay(card?: string): Omit<SayAttrs, 'id'> {
  const c = CARDS.find((x) => x.id === card);
  const { id: _, ...rest } = sayOf(c ? { ...c, pairs: c.pairs.map(([a, b]) => ({ a, b })) } : { title: '', level: 'B1' });
  return rest;
}
export const sayNode = (a: Omit<SayAttrs, 'id'>, id: string): JSONContent & { attrs: Record<string, unknown> & { id: string } } => ({ type: 'pronunciation', attrs: { ...a, id } });

/** What is still to write, in words; '' when it is ready. */
export function sayMissing(a: SayAttrs): string {
  if (!a.text.trim()) return 'Write what learners record first.';
  if (a.pairs.some((p) => !p.a.trim() || !p.b.trim())) return 'Finish the words that sound similar, or remove them.';
  if (a.feedback.kind === 'areas' && !a.feedback.areas.length) return 'Choose what to comment on first.';
  if (a.feedback.kind === 'mark' && !markWords(a).length) return 'The mark needs a word to check. Use one of the words that sound similar in the sentence, or choose the most important word.';
  return '';
}
/** The words a mark counts: the chosen ones that are in the sentence. Never the accent. */
export const markWords = (a: SayAttrs) => chosenWords(practiceOf(a));
export const soundFor = (a: Pick<SayAttrs, 'sounds'>, word: string) => a.sounds.find((s) => s.word.toLowerCase() === word.toLowerCase());
/** What a task with only this practice asks for: listening only when there is something to listen to. */
export const sayAsks = (a: SayAttrs) => (heardPairs(a).length ? 'Listen to the words and say them. Then record the sentence.' : a.pairs.some((p) => p.a.trim() && p.b.trim()) ? 'Say the words. Then record the sentence.' : 'Say the sentence, then record it.');
/** Pairs a learner can listen to: both words have an example. */
export const heardPairs = (a: SayAttrs) => a.pairs.filter((p) => p.a.trim() && p.b.trim() && soundFor(a, p.a) && soundFor(a, p.b));
export const voiceLine = (s?: SaySound) => (!s ? '' : s.own ? s.voice || 'Your teacher' : s.from ? `${s.voice}, voice from ${s.from}` : s.voice ? `Voice: ${s.voice}` : '');

export type StepId = 'listen' | 'pair' | 'record' | 'again' | 'talk';
export const STEP_NAME: Record<StepId, string> = { listen: 'Listen', pair: 'With a partner', record: 'Record', again: 'Record again', talk: 'Talk' };
/** The steps this practice has. In an exam there is only the recording. */
export function stepsOf(a: SayAttrs, exam = false): StepId[] {
  if (exam) return ['record'];
  const pairs = a.pairs.some((p) => p.a.trim() && p.b.trim());
  return [...(heardPairs(a).length ? ['listen' as const] : []), ...(pairs ? ['pair' as const] : []), 'record', 'again', ...(a.talk.trim() || a.questions.length ? ['talk' as const] : [])];
}
/** The feedback in one piece, for reports and anywhere that shows a comment. */
export const backText = (b: SayBack) => [b.clear, ...b.work.map((w) => w.text)].filter((t) => t.trim()).join('\n');
export const lengthOf = (secs?: number) => { const n = Math.max(1, Math.round(secs ?? 0)); return `${n} ${n === 1 ? 'second' : 'seconds'}`; };
/** One practice in a task, wherever it stands. */
export function nodeOf(content: JSONContent | null | undefined, id: string): JSONContent | undefined {
  if (!content) return undefined;
  if (content.type === 'pronunciation' && content.attrs?.id === id) return content;
  for (const n of content.content ?? []) { const got = nodeOf(n, id); if (got) return got; }
  return undefined;
}
