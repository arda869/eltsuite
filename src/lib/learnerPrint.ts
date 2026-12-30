// Learners printing a lesson as a worksheet (Class settings → Printing).
//
// A learner's browser holds a task's public content: the answers are split off into the key
// (splitKey in questions.ts). The worksheet (flattenTask in worksheet.ts) reads the teacher's
// shape. These helpers make a learner's content printable, with the key when the class allows
// it, and turn the learner's own answers into words the worksheet can write in.
//
// Only type imports, so the node tests can load this file as it is.
import type { JSONContent } from '@tiptap/core';
import type { ClassDoc, Item } from './classes';
import type { Responses } from './questions';

// A learner's answer, ready for paper: the words written in a gap or on the lines, the options
// they picked (by index, as the options are listed) or, for matching, the item chosen for each row.
export type PaperAnswer = { text?: string; picks?: number[]; rows?: string[]; /** A training form: the trainee's own fields, and the trainer's once they are done. */ fields?: Record<string, string>; trainer?: Record<string, string> };
export type PaperAnswers = Record<string, PaperAnswer>;

// What the class lets its learners print. Never an exam, and nothing in a locked lesson.
export function learnerPrinting(c: Pick<ClassDoc, 'printing'> | null | undefined, item: (Pick<Item, 'type'> & { locked?: boolean }) | null | undefined): { print: boolean; key: boolean } {
  const print = c?.printing?.learners === true && !!item && item.type !== 'exam' && item.type !== 'flashcards' && item.type !== 'material' && !item.locked;
  return { print, key: print && c?.printing?.key === true };
}

// Plain text of a written answer: rich text keeps its paragraphs as lines.
function plain(r: unknown): string {
  if (r === null || r === undefined) return '';
  if (typeof r === 'string') return r;
  if (typeof r === 'number') return String(r);
  if (typeof r !== 'object' || Array.isArray(r)) return '';
  // A writing frame: each part the learner filled in, on its own line.
  if ('fields' in r) return Object.values((r as { fields?: Record<string, unknown> }).fields ?? {}).filter((x): x is string => typeof x === 'string' && !!x.trim()).join('\n');
  const lines: string[] = [];
  let line = '';
  const walk = (n: JSONContent) => {
    if (n.type === 'text') line += n.text ?? '';
    else if (n.type === 'hardBreak') (lines.push(line), (line = ''));
    n.content?.forEach(walk);
    if (n.type === 'paragraph' || n.type === 'heading' || n.type === 'listItem') (lines.push(line), (line = ''));
  };
  walk(r as JSONContent);
  if (line) lines.push(line);
  return lines.map((x) => x.trim()).filter(Boolean).join('\n');
}

// The learner's answers to the questions in this public content, keyed by question id.
export function paperAnswers(content: JSONContent | null | undefined, responses: Responses | null | undefined, marks: Record<string, { fields?: Record<string, string> }> = {}): PaperAnswers {
  const out: PaperAnswers = {};
  if (!content || !responses) return out;
  const walk = (n: JSONContent) => {
    const a = n.attrs ?? {};
    const id = typeof a.id === 'string' ? a.id : '';
    const r = id ? responses[id] : undefined;
    if (id && n.type === 'tt' && a.mode === 'complete') {
      const fields = (r as { fields?: Record<string, string> } | null | undefined)?.fields, trainer = marks[id]?.fields;
      if (fields || trainer) out[id] = { fields: fields ?? {}, trainer: trainer ?? {} };
    }
    if (id && !a.example && r !== undefined && r !== null) {
      switch (n.type) {
        case 'gap':
        case 'dropgap':
        case 'order': {
          const text = plain(r).trim();
          if (text) out[id] = { text };
          break;
        }
        case 'writing': {
          const text = plain(r).trim();
          if (text) out[id] = { text };
          break;
        }
        case 'choice':
        case 'mcq': {
          const picks = (Array.isArray(r) ? r : [r]).map(Number).filter((x) => Number.isInteger(x) && x >= 0);
          if (picks.length) out[id] = { picks };
          break;
        }
        case 'match': {
          // The answer is the place of the chosen item in the list as the learner saw it.
          const right: string[] = Array.isArray(a.right) ? a.right : [];
          const rows = (Array.isArray(r) ? r : []).map((x) => (typeof x === 'number' && x >= 0 ? right[x] ?? '' : ''));
          if (rows.some(Boolean)) out[id] = { rows };
          break;
        }
      }
    }
    n.content?.forEach(walk);
  };
  walk(content);
  return out;
}

// A shared activity's cards are given out in class, one part to each learner: never on a
// learner's paper, with or without the key.
function withoutSealed(n: JSONContent): JSONContent {
  if (n.type === 'communicativeActivity') {
    const say = String(n.attrs?.instruction ?? '').trim();
    return { type: 'paragraph', content: [{ type: 'text', text: say ? `${say} Your teacher gives you the cards in class.` : 'Your teacher gives you the cards for this in class.', marks: [{ type: 'italic' }] }] };
  }
  return n.content ? { ...n, content: n.content.map(withoutSealed) } : n;
}

// Public content in the shape the worksheet reads, with no answers in it.
function keyless(n: JSONContent): JSONContent {
  const a = n.attrs ?? {};
  let out: JSONContent = n;
  // The word box lists every word to drag (the answers are in it, mixed with the extras).
  if (n.type === 'wordbank') out = { ...n, attrs: { ...a, extras: Array.isArray(a.words) ? a.words : a.extras ?? [] } };
  // Puzzle questions are already split; the worksheet prints them as the learner sees them.
  if (n.type === 'pq') out = { ...n, attrs: { ...a, printPub: true, ...(a.kind === 'fix' ? { data: { ...(a.data ?? {}), sentence: ((a.data?.toks ?? []) as string[]).join(' ') } } : {}) } };
  return out.content ? { ...out, content: out.content.map(keyless) } : out;
}

// A learner's task content made printable. With the key (the class allows it and it was read),
// `merge` puts the answers back, as for the teacher; without it the paper has no answers at all.
export function learnerPaper(content: JSONContent, merge: ((c: JSONContent) => JSONContent) | null): JSONContent {
  const open = withoutSealed(content);
  return merge ? merge(open) : keyless(open);
}
