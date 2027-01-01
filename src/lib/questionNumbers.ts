import type { JSONContent } from '@tiptap/core';

import { listLabel } from './listLabel';
import { olStarts } from './olNumbers';

// How a task's questions are numbered, for learners (TaskRenderer), in the lesson editor
// (src/editor/questionNumbering.ts) and on paper (src/lib/worksheet.ts), so all three agree. Nothing is
// numbered twice:
//  - a line with a number of its own (a numbered list, “3 …” or “3. …” typed by the teacher, a table row
//    that starts with its number) has that one number, however many questions are in it;
//  - a part (a, b) with one question has only its letter, and a task with one question no number at all;
//  - every other question (gaps in a text, a form, a dialogue) has a small number before it: 1, 2… in
//    reading order, one per matching row, going on from the numbered lines before it.

export const NUMBERED_TYPES = ['gap', 'mcq', 'choice', 'match', 'dropgap', 'order', 'writing', 'pq', 'clock', 'calendar'];

// A clock that only shows a time, or a calendar to read, is something to read, not a question.
export const readOnlyClock = (n: JSONContent) => (n.type === 'clock' && n.attrs?.mode === 'show') || (n.type === 'calendar' && (n.attrs?.mode ?? 'read') === 'read');

/** A box to tick: circles or boxes with more than one answer allowed, and only one option written. It is not a
 * question, so it takes no number. */
export const isTickBox = (n: JSONContent) => n.type === 'choice' && !n.attrs?.example && !!n.attrs?.multi && n.attrs.display === 'radio' && ((n.attrs.options ?? []) as string[]).filter((o) => o?.trim()).length === 1;

/** The numbered line a question is in. `label`: the line's number ('' for a part with one question, whose
 * letter is enough); `at` and `of`: which of the line's questions it is. */
export type QuestionLine = { key: number; label: string; at: number; of: number };

export type QuestionNumbers = {
  numbers: Record<string, number>; // each question's number (a matching block's first row)
  listed: Set<string>; // questions that show no number of their own
  lines: Record<string, QuestionLine>; // for those in a line with its own number
  hasExample: boolean;
  count: number; // how many numbers were used
  starts: WeakMap<object, number>; // each numbered list's first number
};

const isQuestion = (node: JSONContent) => !!node.attrs?.id && !node.attrs.example && NUMBERED_TYPES.includes(node.type ?? '') && !(node.type === 'pq' && node.attrs.kind === 'speaking') && !readOnlyClock(node) && !isTickBox(node);
/** How many numbers a question takes: a matching set and minimal pairs have one for each row. */
export const rowsOf = (node: JSONContent): number => {
  const a = node.attrs ?? {};
  // Rows as they are shown: one taken out leaves its place in the saved list (keptPlaces.ts).
  if (node.type === 'match') return Math.max(1, (a.kept?.rows?.at ?? a.left ?? a.pairs ?? []).length);
  if (node.type !== 'pq') return 1;
  // A pair with no word to hear, or one word only, isn't shown to learners yet.
  if (a.kind === 'pairs') return Math.max(1, ((a.data?.items ?? []) as { say?: string; options?: string[] }[]).filter((it) => it.say?.trim() && (it.options ?? []).filter((o) => o.trim()).length > 1).length);
  return a.kind === 'matching' ? Math.max(1, (a.kept?.rows?.at ?? a.data?.statements ?? []).length) : 1;
};
const rowed = (node: JSONContent) => node.type === 'match' || (node.type === 'pq' && ['matching', 'pairs'].includes(node.attrs?.kind));

/** The question elements (an example too) in lines and table rows whose number the teacher typed, and that
 * number. “10 people came” is not a numbered line: a bare number counts only when the next or the one
 * before it is there too; “3.” or “3)” is enough on its own. */
function typedLines(content: JSONContent): Map<JSONContent, { label: string; key: object }> {
  type Line = { n: number; label: string; sure: boolean; asks: JSONContent[] };
  const found: Line[] = [];
  const asksIn = (node: JSONContent): JSONContent[] => (NUMBERED_TYPES.includes(node.type ?? '') && !rowed(node) ? [node] : (node.content ?? []).flatMap(asksIn));
  const START = /^\s*[([]?(\d{1,3}|[a-z](?=[).]))([).\]:]*)(?:\s|$)/;
  const read = (text: string): Omit<Line, 'asks'> | null => {
    const m = START.exec(text);
    return m && { n: /\d/.test(m[1]) ? Number(m[1]) : m[1].charCodeAt(0) - 96, label: m[1], sure: !!m[2] };
  };
  const visit = (node: JSONContent) => {
    if (node.type === 'orderedList') return; // its lines have their numbers
    if (node.type === 'tableRow') {
      const first = node.content?.[0], text = plain(first).trim();
      const row = /^[([]?(\d{1,3})[).\]:]*$/.exec(text);
      const asks = (node.content ?? []).slice(1).flatMap(asksIn);
      if (row && !asksIn(first ?? {}).length && asks.length) { found.push({ n: Number(row[1]), label: row[1], sure: false, asks }); return; }
    }
    let line: Line | null = null;
    for (const child of node.content ?? []) {
      if (child.type !== 'paragraph') { line = null; visit(child); continue; }
      if (!child.content?.length) { line = null; continue; }
      // A line can also be broken with Shift+Enter.
      let start = true, text = '';
      const items = child.content;
      items.forEach((c, i) => {
        if (c.type === 'hardBreak') { start = true; text = ''; return; }
        if (start && c.type === 'text') { text += c.text ?? ''; if (items[i + 1]?.type === 'text') return; }
        if (start) {
          const got = read(text + (c.type === 'text' ? '' : ' '));
          if (got) found.push((line = { ...got, asks: [] }));
          start = false;
        }
        // The second line of a numbered exchange (“B  Yes, …”) belongs to its number.
        if (line) line.asks.push(...asksIn(c));
      });
    }
  };
  visit(content);
  const out = new Map<JSONContent, { label: string; key: object }>();
  found.forEach((line, i) => {
    const near = [found[i - 1], found[i + 1]].some((x) => x && Math.abs(x.n - line.n) === 1 && /\d/.test(x.label) === /\d/.test(line.label));
    if (near || line.sure) for (const node of line.asks) out.set(node, { label: line.label, key: line });
  });
  return out;
}
const plain = (n?: JSONContent): string => (n?.type === 'text' ? n.text ?? '' : (n?.content ?? []).map(plain).join(''));

/** `cards`: which cards of a random pick count (learners: only those drawn). By default, all of them. */
export function numberQuestions(content: JSONContent | null | undefined, { asExample = false, cards }: { asExample?: boolean; cards?: (node: JSONContent) => Iterable<number> } = {}): QuestionNumbers {
  let n = 0, keys = 0;
  const numbers: Record<string, number> = {};
  const listed = new Set<string>();
  const lines: Record<string, QuestionLine> = {};
  let hasExample = false;
  // A numbered list with questions goes on from the question before it (in a part: from that part's own), so
  // `last` is the last number given here and `moved` how far the lists after it have to follow.
  const plainStarts = olStarts(content), starts = new WeakMap<object, number>();
  let last = 0, moved = 0;
  const typed = content ? typedLines(content) : new Map<JSONContent, { label: string; key: object }>();
  type Line = { key: number; label: string; ids: string[] };
  const typedAs = new Map<object, Line>();
  const close = (line: Line) => line.ids.forEach((id, at) => { listed.add(id); lines[id] = { key: line.key, label: line.label, at, of: line.ids.length }; });
  const walk = (node: JSONContent, line?: Line) => {
    if (node.type === 'orderedList') {
      const type = String(node.attrs?.listType ?? '1'), set = typeof node.attrs?.start === 'number' && node.attrs.start !== 1;
      // A list inside a table or a box keeps the first number the teacher gave it.
      let start = plainStarts.get(node) ?? (set ? Number(node.attrs!.start) : 1);
      if (type === '1' && !set && plainStarts.has(node)) {
        start += moved;
        if (holdsQuestion(node) && start <= last) { moved += last + 1 - start; start = last + 1; }
      } else if (type === '1' && set) moved = 0; // the lists after this one go on from the teacher's number
      starts.set(node, start);
      node.content?.forEach((li, i) => {
        const own: Line = { key: ++keys, label: listLabel(start + i, String(node.attrs?.listType ?? '1')), ids: [] };
        li.content?.forEach((c) => walk(c, own));
        close(own);
      });
      return;
    }
    if (node.type === 'randomPick' && cards) {
      for (const i of cards(node)) if (node.content?.[i]) walk(node.content[i], line);
      return;
    }
    if (node.type === 'subTask') {
      const before = new Set(Object.keys(numbers)), outside = [last, moved];
      last = moved = 0;
      node.content?.forEach((c) => walk(c, line));
      [last, moved] = [Math.max(outside[0], n), outside[1]];
      const own = Object.keys(numbers).filter((id) => !before.has(id));
      if (own.length === 1 && !listed.has(own[0]) && !hasRows(node, own[0]) && !examples(node)) close({ key: ++keys, label: '', ids: own });
      return;
    }
    if (node.attrs?.example && NUMBERED_TYPES.includes(node.type ?? '')) hasExample = true;
    if (isTickBox(node) && node.attrs?.id) listed.add(String(node.attrs.id));
    if (isQuestion(node)) {
      const id = String(node.attrs!.id), mark = typed.get(node);
      let at = line;
      if (!at && mark) {
        at = typedAs.get(mark.key) ?? { key: ++keys, label: mark.label, ids: [] };
        typedAs.set(mark.key, at);
      }
      if (asExample) numbers[id] = 0;
      else if (at && !rowed(node)) {
        // The line's own number is the question's, and what comes after goes on from it.
        const said = Number(at.label);
        numbers[id] = said > 0 ? said : at.ids.length ? n : n + 1;
        n = Math.max(n, numbers[id]);
        last = Math.max(last, numbers[id]);
        at.ids.push(id);
      } else {
        numbers[id] = n + 1;
        n += rowsOf(node);
        last = n;
      }
    }
    node.content?.forEach((c) => walk(c, line));
  };
  if (content) walk(content);
  typedAs.forEach(close);
  // One question in the whole task: nothing to tell apart, so no number.
  const numbered = Object.keys(numbers);
  if (!asExample && !hasExample && numbered.length === 1 && n === 1) listed.add(numbered[0]);
  return { numbers, listed, lines, hasExample, count: n, starts };
}
const holdsQuestion = (node: JSONContent): boolean => isQuestion(node) || !!node.content?.some(holdsQuestion);
const hasRows = (node: JSONContent, id: string): boolean => (node.attrs?.id === id ? rowsOf(node) > 1 : !!node.content?.some((c) => hasRows(c, id)));
const examples = (node: JSONContent): boolean => !!node.attrs?.example || !!node.content?.some(examples);

/** The examples in a line with its own number: they need no 0. */
export function numberedExamples(content: JSONContent | null | undefined): Set<JSONContent> {
  const out = new Set<JSONContent>();
  if (!content) return out;
  for (const node of typedLines(content).keys()) if (node.attrs?.example) out.add(node);
  const walk = (node: JSONContent, inside: boolean) => { if (inside && node.attrs?.example) out.add(node); node.content?.forEach((c) => walk(c, inside || node.type === 'orderedList')); };
  walk(content, false);
  return out;
}

const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
/** A question's number said in words, for a screen reader: “3”, or “3, second answer”. */
export const saidNumber = (q: QuestionNumbers, id: string) => {
  const line = q.lines[id];
  return (line?.label || String(q.numbers[id] ?? '')) + (line && line.of > 1 ? `, ${NTH[line.at] ?? `${line.at + 1}th`} answer` : '');
};

/** What a question shows as its number, or '' for none. */
export const questionLabel = (q: QuestionNumbers, id: string) => (q.listed.has(id) ? '' : String(q.numbers[id] ?? ''));

// A question whose options are listed under it (true or false, circles) has its number at the start of
// its sentence. A paragraph may hold only those options: then the number goes on the sentence before. So does
// the number of a place to write, unless the teacher typed a number there.
export type Leads = { byParagraph: WeakMap<JSONContent, string>; following: Set<string> };
export function questionLeads(content: JSONContent | null | undefined): Leads {
  const byParagraph = new WeakMap<JSONContent, string>();
  const following = new Set<string>();
  const hasPrompt = (node: JSONContent) => node.type === 'paragraph'
    && !!node.content?.some(child => child.type === 'text' && !!child.text?.trim())
    && !node.content?.some(child => !!child.attrs?.id && NUMBERED_TYPES.includes(child.type ?? ''));
  const loneStackedChoice = (node: JSONContent) => {
    if (node.type !== 'paragraph') return null;
    const meaningful = (node.content ?? []).filter(child => child.type !== 'text' || !!child.text?.trim());
    return meaningful.length === 1 && meaningful[0].type === 'choice'
      && meaningful[0].attrs?.display === 'radio' && !meaningful[0].attrs?.example
      ? String(meaningful[0].attrs?.id ?? '') : null;
  };
  const writes = (node: JSONContent, before?: JSONContent) => (node.type === 'writing' && node.attrs?.id && !node.attrs.example && !/^\s*[([]?(\d{1,3}|[a-z])[).\]:]/.test(plain(before)) ? String(node.attrs.id) : null);
  const pair = (node: JSONContent) => {
    const children = node.content ?? [];
    children.forEach((child, index) => {
      const previous = children[index - 1];
      const id = loneStackedChoice(child) ?? writes(child, previous);
      if (id && previous && hasPrompt(previous)) {
        byParagraph.set(previous, id);
        following.add(id);
      }
      pair(child);
    });
  };
  if (content) pair(content);
  return { byParagraph, following };
}

/** The question numbered at the start of this paragraph, if any, and whether the paragraph holds only
 * options whose number is on the sentence before. */
export function paragraphLead(node: JSONContent, leads: Leads): { lead: string; follows: boolean } {
  const qs = (node.content ?? []).filter((c) => c.attrs?.id && NUMBERED_TYPES.includes(c.type ?? '') && !c.attrs.example);
  const local = qs.length === 1 && qs[0].type === 'choice' && (qs[0].attrs?.display ?? 'dropdown') === 'radio' ? String(qs[0].attrs!.id) : '';
  const follows = leads.following.has(local);
  return { lead: leads.byParagraph.get(node) ?? (follows ? '' : local), follows };
}
