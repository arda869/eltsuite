import type { JSONContent } from '@tiptap/react';
import { splitKey } from './questions';
import { untouchedTitle } from './taskName';
import { hasAnswer, taskQuestions } from '../../functions/ai/task-keys.js';

// Which buttons stand in the quiet line under a task in the lesson editor (src/lessons/TaskLine.tsx). Plain rules, read
// from the task here in the browser: no AI is asked. A button is there only when pressing it would do something.
//
// The order is what helps most now: the rest of a half-written task, then its answers, then somebody else's eyes on it,
// then another version. Never more than three, so with four the last waits until one of the others is done.

export type LineButton = 'finish' | 'key' | 'check' | 'version';
export const MOST_BUTTONS = 3;
/** Longer than this can't be read in one go by our server (functions/ai/file-task-tools.js), so nothing is offered. */
export const MOST_LETTERS = 40_000;
export type LineTask = {
  title: string; instructions: string; content: JSONContent | null | undefined;
  /** It has an easier or harder version, or is one. */ hasVersion?: boolean;
  /** It was read through as it is now, so there is nothing new to look at. */ justChecked?: boolean;
};

const plain = (n: JSONContent | null | undefined): string => !n ? '' : n.type === 'text' ? n.text ?? '' : n.type === 'hardBreak' ? '\n' : (n.content ?? []).map(plain).join('');
const all = (n: JSONContent): JSONContent[] => [n, ...(n.content ?? []).flatMap(all)];
const count = (s: string) => s.match(/[\p{L}\p{N}’']+/gu)?.length ?? 0;
const said = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
const filled = (v: unknown) => Array.isArray(v) ? v.filter(said).length : 0;
const BLOCKS = new Set(['paragraph', 'heading']);
const empty = (n: JSONContent): boolean => ['paragraph', 'listItem', 'orderedList', 'bulletList'].includes(n.type ?? '') && (n.content ?? []).every((c) => c.type === 'hardBreak' || (c.type === 'text' ? !c.text?.trim() : empty(c)));

/** Every word learners can read, also those inside questions. */
function wordsOf(content: JSONContent): number {
  const walk = (v: unknown): number => typeof v === 'string' ? count(v) : Array.isArray(v) ? v.reduce<number>((n, x) => n + walk(x), 0) : v && typeof v === 'object' ? Object.values(v).reduce<number>((n, x) => n + walk(x), 0) : 0;
  return all(content).reduce((n, x) => n + count(x.type === 'text' ? x.text ?? '' : '') + walk(x.attrs?.options) + walk(x.attrs?.left) + walk(x.attrs?.right) + (x.type === 'pq' ? walk(x.attrs?.data) : 0) + (x.type === 'writing' ? walk(x.attrs?.prompt) : 0), 0);
}

const PUZZLES = new Set(['crossword', 'wordsearch', 'snake']);
/** A question that is there but has too little in it to be done. */
function halfMade({ type, attrs = {} }: JSONContent): boolean {
  if (type === 'choice' || type === 'mcq') return filled(attrs.options) < 2;
  if (type === 'match') return Math.min(filled(attrs.left), filled(attrs.right)) < 3;
  if (type === 'order') return !said(attrs.sentence);
  if (type !== 'pq') return false;
  const d = (attrs.data ?? {}) as Record<string, unknown>;
  const lists = Object.values(d).filter(Array.isArray), texts = Object.values(d).filter((v) => typeof v === 'string');
  return !!(lists.length || texts.length) && !texts.some(said) && lists.every((l) => !l.some((x) => said(x) || !!x && typeof x === 'object' && Object.values(x).some((y) => said(y) || filled(y) > 0)));
}
/** Questions that have one answer to write down. A writing task has none: a model answer is the teacher's own extra. Words
 *  to put in order are written as their answer. */
const ANSWERED = new Set(['fix', 'transform', 'odd', 'categorise', 'gapped', 'matching', 'pairs', 'highlight', 'sentences']);
const keyed = (n: JSONContent) => ['gap', 'choice', 'mcq', 'match', 'dropgap'].includes(n.type ?? '') || n.type === 'pq' && ANSWERED.has(String(n.attrs?.kind));

const NUMBERS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
/** “Answer the six questions”: how many the instruction says there are. */
export function promised(instructions: string): number {
  const m = /\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:[\p{L}-]+\s+)?(?:questions|sentences|gaps|statements|items|words|pairs|mistakes)\b/iu.exec(instructions);
  const before = m ? instructions.slice(0, m.index) : '';
  // “Write five sentences” is what learners do, not what is there. So is “at least” and “up to”.
  if (!m || /\b(write|make|add|say|find|use|think of|ask|choose|at least|up to|about)\s+(?:the\s+)?$/i.test(before)) return 0;
  return NUMBERS[m[1].toLowerCase()] ?? Number(m[1]);
}
const SMALL = new Set(['gap', 'choice', 'mcq', 'dropgap']);
/** The last words stop in the middle: after “and the”, a comma, or a colon with nothing under it. */
const hanging = (text: string) => /[,;:]\s*$/.test(text) || count(text) > 1 && /\b(a|an|the|and|or|but|because|to|of|with|in|is|are|if|when)\s*$/i.test(text);

/** Begun, and plainly not finished. */
export function unfinished(t: LineTask): boolean {
  const content = t.content, blocks = content?.content ?? [], written = blocks.filter((b) => !empty(b));
  if (!written.length) return count(t.instructions) >= 2;
  const nodes = all(content!), questions = [...taskQuestions(content).values()] as JSONContent[];
  if (questions.some((q) => !PUZZLES.has(String(q.attrs?.kind)) && halfMade(q))) return true;
  // A numbered place with nothing in it yet: an empty item in a list, or “4.” alone on a line.
  const lists = nodes.filter((n) => n.type === 'orderedList' || n.type === 'bulletList'), items = lists.flatMap((l) => (l.content ?? []).filter((i) => !empty(i)));
  if (lists.some((l) => (l.content?.length ?? 0) > 1 && empty(l.content!.at(-1)!))) return true;
  const last = written.at(-1)!, lastLine = BLOCKS.has(last.type ?? '') && !all(last).some((n) => n.attrs?.id) ? plain(last).trim() : '';
  if (/^\d{1,2}[.)]?$/.test(lastLine) || hanging(lastLine)) return true;
  const typed = written.filter((b) => BLOCKS.has(b.type ?? '') && /^\s*\d{1,2}[.)]\s*\S/.test(plain(b))).length;
  const there = Math.max(questions.length, items.length, typed, ...questions.map((q) => Math.max(filled(q.attrs?.left), Array.isArray((q.attrs?.data as { items?: unknown[] } | undefined)?.items) ? (q.attrs!.data as { items: unknown[] }).items.length : 0)));
  if (there && promised(t.instructions) > there) return true;
  // One to three short questions are the start of a set, unless they are gaps in a text of their own.
  const small = questions.filter((q) => SMALL.has(q.type ?? ''));
  if (small.length && small.length === questions.length && small.length <= 3) return !written.some((b) => b.type === 'paragraph' && count(plain(b)) >= 25);
  return !questions.length && (typed || items.length) > 0 && (typed || items.length) <= 2 && !nodes.some((n) => BLOCKS.has(n.type ?? '') && count(plain(n)) >= 25);
}

/** The buttons for this task, the most useful first. */
export function lineButtons(t: LineTask): LineButton[] {
  if (!t.content || JSON.stringify(t.content).length + t.instructions.length > MOST_LETTERS) return [];
  const has = t.content.content?.some((b) => !empty(b));
  if (!has && !t.instructions.trim()) return untouchedTitle(t.title) || count(t.title) < 2 ? [] : ['finish'];
  const { content, key } = splitKey(t.content), questions = [...taskQuestions(content).entries()] as [string, JSONContent][];
  const words = wordsOf(content), more = unfinished(t), enough = words >= 20 || questions.length >= 3;
  const missing = questions.some(([id, q]) => keyed(q) && !halfMade(q) && !hasAnswer(key[id]));
  // A version keeps the task's pictures and recordings, which takes longer than fits here: the Tools menu makes those.
  const media = all(content).some((n) => ['media', 'inlineMedia', 'picture', 'image', 'communicativeActivity'].includes(n.type ?? ''));
  return ([more && 'finish', missing && 'key', has && enough && !t.justChecked && 'check', enough && !more && !t.hasVersion && !media && (words >= 25 || questions.length >= 4) && 'version'] as (LineButton | false)[]).filter((b): b is LineButton => !!b).slice(0, MOST_BUTTONS);
}
