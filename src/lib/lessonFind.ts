import type { JSONContent } from '@tiptap/react';
import { findIn, LINE, OBJECT, replacementFor, WALL, type FindOptions } from '../collab/findText';
import { questionIds, scoreQuestion, splitKey } from './questions';
import type { Words } from './taskMerge';

// Find and replace in a whole lesson: each task's title, its instruction, its text and the words in its questions,
// activities and games. The search itself is Collab's (collab/findText.ts). An answer is one of the words searched, so it
// changes with the text around it; a change that would leave a question without its answer is not made.
// Only plain logic: test/lesson-find.test.mjs.

export type FindTask = { id: string; words: Words };
/** One match. `path`: the element in the task's content (or its instruction) from the top; `field`: the words of the element it is in. */
export type Spot = { taskId: string; where: 'title' | 'instruction' | 'text' | 'field'; path: number[]; field?: string; from: number; to: number; groups: string[]; text: string; before: string; after: string };
export type Find = { query: string; options: FindOptions };

const ASK = ['hint', 'feedback'], CARD = ['title', 'match', 'call', 'useful', 'taboo.*'];
/** The words an element keeps in its settings. Never ids, addresses, times or a sound's script. */
const FIELDS: Record<string, string[]> = {
  gap: ['answers.*', ...ASK], dropgap: ['answer', ...ASK], wordbank: ['extras.*'], order: ['sentence', ...ASK],
  mcq: ['prompt', 'options.*', 'optFeedback.*', ...ASK], choice: ['prompt', 'options.*', 'optFeedback.*', ...ASK],
  match: ['pairs.*.left', 'pairs.*.right', 'extras.*', ...ASK], writing: ['model', ...ASK],
  reflect: ['title', 'items.*.prompt', 'items.*.options.*'], survey: ['title', 'questions.*.prompt', 'questions.*.options.*'],
  subTask: ['instr', 'paperInstr'], textBox: ['label', 'meta'], reveal: ['label'], dialogue: ['speakers.*'], picturePanel: ['badge', 'bubble'], linkCard: ['title', 'note'],
  board: ['prompt'], drawBoard: ['prompt'], upload: ['note'], timeline: ['title', 'sentence', 'items.*.label', 'items.*.text'], diagram: ['title'], diagramCell: ['label'], media: ['title'], inlineMedia: ['title'],
  cueCards: ['cards.*.kicker', 'cards.*.title', 'cards.*.text', 'cards.*.points.*', 'cards.*.close', 'cards.*.note'],
  communicativeActivity: ['instruction'], pickCard: CARD, miniGame: ['mini.title', 'mini.items.*.w', 'mini.items.*.c'],
};
const PACK = ['instruction', 'first', 'keyWord', 'before', 'after', 'answers.*', 'sentence', 'wrong', 'fixes.*', 'cats.*.name', 'cats.*.items.*', 'text', 'items.*', 'items.*.say', 'items.*.options.*', 'points.*.label', 'extras.*', 'words.*', 'words.*.word', 'words.*.clue', 'removed.*', 'options.*', 'names.*', 'statements.*.text', 'prompt', 'questions.*'].map((f) => 'data.' + f);
const fieldsFor = (n: JSONContent) => (n.type === 'pq' ? [...PACK, ...ASK] : FIELDS[n.type ?? ''] ?? []);

type Box = Record<string, unknown>;
const at = (v: unknown, keys: string[]): unknown => keys.reduce<unknown>((x, k) => (x && typeof x === 'object' ? (x as Box)[k] : undefined), v);
function put<T>(v: T, [k, ...rest]: string[], value: unknown): T {
  if (k === undefined) return value as T;
  if (Array.isArray(v)) return v.map((x, i) => (String(i) === k ? put(x, rest, value) : x)) as T;
  return { ...(v as Box), [k]: put((v as Box)?.[k], rest, value) } as T;
}
/** Every field of an element that has words in it: where it is, and the words. */
export function wordFields(n: JSONContent): [string, string][] {
  const out: [string, string][] = [], a = n.attrs ?? {};
  const go = (v: unknown, keys: string[], done: string[]) => {
    const [k, ...rest] = keys;
    if (k === undefined) { if (typeof v === 'string' && v) out.push([done.join('.'), v]); return; }
    if (k === '*') { if (Array.isArray(v)) v.forEach((x, i) => go(x, rest, [...done, String(i)])); return; }
    if (v && typeof v === 'object') go((v as Box)[k], rest, [...done, k]);
  };
  if (a.sealed) return out;
  for (const f of fieldsFor(n)) go(a, f.split('.'), []);
  return out;
}
/** The words to look in, letter for letter. What is not the teacher's words ({{1}} for a gap, the marks round words to find) can't be matched. */
const lookIn = (n: JSONContent, field: string, text: string) => n.type === 'pq' && field === 'data.text' ? text.replace(n.attrs?.kind === 'highlight' ? /\{\{|\}\}/g : /\{\{\d+\}\}/g, (m) => WALL.repeat(m.length)) : text;

const isLine = (n: JSONContent) => !!n.content?.some((c) => c.type === 'text' || c.type === 'hardBreak') || n.type === 'paragraph' || n.type === 'heading';
const ownText = (n: JSONContent) => (n.content ?? []).map((c) => (c.type === 'text' ? c.text ?? '' : c.type === 'hardBreak' ? LINE : OBJECT)).join('');
const plain = (s: string) => s.replace(new RegExp(`[${LINE}\\s]+`, 'g'), ' ').split(OBJECT).join('___').split(WALL).join('');

const hits = (text: string, f: Find) => findIn(text, f.query, f.options).filter((m) => !m.text.includes(OBJECT) && !m.text.includes(WALL));
type Hit = ReturnType<typeof hits>[number];

function walk(root: JSONContent | null | undefined, see: (n: JSONContent, path: number[]) => void) {
  const go = (n: JSONContent, path: number[]) => { see(n, path); n.content?.forEach((c, i) => go(c, [...path, i])); };
  if (root) go(root, []);
}

/** Every match in the lesson, in its order. */
export function findInLesson(tasks: FindTask[], f: Find): Spot[] {
  const out: Spot[] = [];
  if (!f.query) return out;
  for (const { id, words } of tasks) {
    const look = (text: string, where: Spot['where'], path: number[], field?: string) => {
      for (const m of hits(text, f)) out.push({ taskId: id, where, path, ...(field ? { field } : {}), ...m, before: plain(text.slice(Math.max(0, m.from - 24), m.from)), after: plain(text.slice(m.to, m.to + 32)) });
    };
    look(words.title, 'title', []);
    if (words.instrDoc) walk(words.instrDoc, (n, path) => { if (isLine(n)) look(ownText(n), 'instruction', path); }); else look(words.instructions, 'instruction', []);
    walk(words.content, (n, path) => {
      for (const [field, text] of wordFields(n)) look(lookIn(n, field, text), 'field', path, field);
      if (isLine(n)) look(ownText(n), 'text', path);
    });
  }
  return out;
}

// Changing -------------------------------------------------------------------------------------------------

type Edit = { from: number; to: number; text: string };
/** The new words in a line, with the marks of the first letter they replace. */
function intoLine(n: JSONContent, edits: Edit[]): JSONContent {
  type Part = { ch: string; node: JSONContent };
  const all = (n.content ?? []).flatMap((node): Part[] => (node.type === 'text' ? (node.text ?? '').split('').map((ch) => ({ ch, node })) : [{ ch: '', node }]));
  for (const e of [...edits].sort((a, b) => b.from - a.from)) {
    const first = all.slice(e.from, e.to).find((p) => p.node.type === 'text')?.node ?? { type: 'text' };
    all.splice(e.from, e.to - e.from, ...e.text.split('').map((ch): Part => (ch === LINE || ch === '\n' ? { ch: '', node: { type: 'hardBreak' } } : { ch, node: first })));
  }
  const content: JSONContent[] = [];
  type Run = { node: JSONContent; made: JSONContent };
  let last = null as Run | null;
  for (const { ch, node } of all) {
    if (node.type !== 'text') { content.push(node); last = null; }
    else if (last && (last.node === node || JSON.stringify(last.node.marks ?? []) === JSON.stringify(node.marks ?? []))) last.made.text += ch;
    else { last = { node, made: { ...node, text: ch } }; content.push(last.made); }
  }
  const { content: _was, ...rest } = n;
  return content.length ? { ...rest, content } : rest;
}
const intoText = (text: string, edits: Edit[]) => [...edits].sort((a, b) => b.from - a.from).reduce((s, e) => s.slice(0, e.from) + e.text.split(LINE).join(' ').split('\n').join(' ').split('\t').join(' ') + s.slice(e.to), text);
/** A field's words with marks: the same change, when they say the same. */
function intoRich(doc: JSONContent | undefined, was: string, edits: Edit[]): JSONContent | null {
  const line = doc?.content?.length === 1 ? doc.content[0] : null;
  return line && ownText(line) === was ? { ...doc, content: [intoLine(line, edits)] } : null;
}

/** What keeps a question right: its marks, and the words it is found by. */
function worth(n: JSONContent): number {
  if (!questionIds(n).length) return 0;
  const { key } = splitKey({ type: 'doc', content: [{ ...n, content: undefined }] }, true), k = key[n.attrs?.id];
  if (!k) return 0;
  const inner = k.kind === 'pack' ? k.k as { range?: number[]; map?: number[]; fixes?: string[] } : null;
  return scoreQuestion(k, undefined).max * 100 + (inner?.range?.length ? 1 : 0) + (inner?.fixes?.length ? 1 : 0) + (inner?.map?.filter((m) => m >= 0).length ?? 0) + (k.kind === 'gap' ? k.answers.length : 0);
}
// Words of one question that must go on saying the same: the wrong words and the sentence they are in, the word said and
// the choices beside it. One of them changed takes the others with it.
const tied = (n: JSONContent, field: string): RegExp | null => {
  if (n.type !== 'pq') return null;
  if (n.attrs?.kind === 'fix' && /^data\.(sentence|wrong)$/.test(field)) return /^data\.(sentence|wrong)$/;
  const pair = n.attrs?.kind === 'pairs' ? /^data\.items\.(\d+)\./.exec(field) : null;
  return pair ? new RegExp(`^data\\.items\\.${pair[1]}\\.`) : null;
};

function changeFields(n: JSONContent, chosen: Map<string, Hit[]>, f: Find, to: string): JSONContent {
  const wild = !!f.options.wildcards, edit = (m: Hit): Edit => ({ from: m.from, to: m.to, text: replacementFor(to, m, wild) }), all = wordFields(n);
  for (const field of [...chosen.keys()]) { const also = tied(n, field); if (also) for (const [g, text] of all) if (also.test(g)) { const found = hits(lookIn(n, g, text), f); if (found.length) chosen.set(g, found); } }
  let attrs = n.attrs as Box;
  for (const [field, text] of all) {
    const found = chosen.get(field);
    if (!found) continue;
    const edits = found.map(edit), now = intoText(text, edits), keys = field.split('.');
    attrs = put(attrs, keys, now);
    // Its bold and coloured words, kept beside it: by the field, or by the words themselves.
    const rich = { ...(attrs.richWords as Record<string, JSONContent> | undefined) };
    if (attrs.richWords) {
      const own = new Set([field, field.replace(/^data\./, '')]);
      for (const [k, doc] of Object.entries(rich)) {
        const byWords = k.includes(':') && k.slice(k.indexOf(':') + 1) === text.trim() && keys.some((x) => x === k.slice(0, k.indexOf(':')) || x + 's' === k.slice(0, k.indexOf(':')) || k.startsWith(x));
        if (!own.has(k) && !byWords) continue;
        delete rich[k];
        const next = intoRich(doc, text, edits);
        if (next) rich[byWords ? k.slice(0, k.indexOf(':') + 1) + now.trim() : k] = next;
      }
      attrs = { ...attrs, richWords: Object.keys(rich).length ? rich : null };
    }
    const last = keys[keys.length - 1], up = keys.slice(0, -1), beside = [...up, last + 'Doc'], doc = at(attrs, beside);
    if (doc) attrs = put(attrs, beside, intoRich(doc as JSONContent, text, edits));
    if (n.type === 'miniGame' && up[1] === 'items') {
      const line = at(attrs, up) as { rich?: Box; kept?: Record<string, { w?: string; c?: string }> };
      if (line.rich?.[last]) { const next = intoRich(line.rich[last] as JSONContent, text, edits), left = { ...line.rich, [last]: next }; if (!next) delete (left as Box)[last]; attrs = put(attrs, [...up, 'rich'], left); }
      // What the line was in another game says the same words.
      if (line.kept) attrs = put(attrs, [...up, 'kept'], Object.fromEntries(Object.entries(line.kept).map(([k, x]) => [k, { ...x, ...Object.fromEntries((['w', 'c'] as const).filter((s) => typeof x[s] === 'string').map((s) => [s, intoText(x[s]!, hits(x[s]!, f).map(edit))])) }])));
    }
  }
  return { ...n, attrs };
}

const key = (s: Pick<Spot, 'where' | 'path' | 'field'>) => `${s.where}:${s.path.join('.')}:${s.field ?? ''}`;
/** The task with the matches replaced: all of them, or only the ones given. `kept`: matches left as they were, because a question would have lost its answer. */
export function replaceInTask(task: FindTask, f: Find, to: string, only?: Spot[]): { words: Words; done: number; kept: number } {
  const wild = !!f.options.wildcards, spots = findInLesson([task], f).filter((s) => !only || only.some((o) => key(o) === key(s) && o.from === s.from && o.to === s.to));
  const by = new Map<string, Spot[]>();
  for (const s of spots) by.set(key(s), [...(by.get(key(s)) ?? []), s]);
  const edits = (list: Spot[]) => list.map((m) => ({ from: m.from, to: m.to, text: replacementFor(to, m, wild) }));
  let kept = 0;
  const go = (n: JSONContent, where: 'text' | 'instruction', path: number[]): JSONContent => {
    let out = n;
    const fields = where === 'text' ? spots.filter((s) => s.where === 'field' && s.path.join('.') === path.join('.')) : [];
    if (fields.length) {
      const chosen = new Map<string, Hit[]>();
      for (const s of fields) chosen.set(s.field!, [...(chosen.get(s.field!) ?? []), s]);
      const next = changeFields(n, chosen, f, to);
      if (worth(next) < worth(n)) kept += fields.length; else out = next;
    }
    if (n.content) { const content = n.content.map((c, i) => go(c, where, [...path, i])); if (content.some((c, i) => c !== n.content![i])) out = { ...out, content }; }
    const mine = by.get(key({ where, path }));
    return mine ? intoLine(out, edits(mine)) : out;
  };
  const { words } = task, title = by.get(key({ where: 'title', path: [] })), told = by.get(key({ where: 'instruction', path: [] }));
  const next: Words = { ...words, content: go(words.content, 'text', []) };
  if (title) next.title = intoText(words.title, edits(title));
  if (words.instrDoc) {
    next.instrDoc = go(words.instrDoc, 'instruction', []);
    // The plain words beside it, as the instruction's own field writes them (InstrEditor).
    const said = (n: JSONContent): string => (n.type === 'text' ? n.text ?? '' : n.type === 'hardBreak' ? ' ' : (n.content ?? []).map(said).join(n.type === 'paragraph' || n.type === 'heading' ? '' : ' '));
    if (next.instrDoc !== words.instrDoc) next.instructions = said(next.instrDoc).replace(/\s+/g, ' ').trim();
  } else if (told) next.instructions = intoText(words.instructions, edits(told));
  return { words: next, done: spots.length - kept, kept };
}
