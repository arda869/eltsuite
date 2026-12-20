import type { JSONContent } from '@tiptap/core';

// How a task's questions are numbered on screen: by learners (TaskRenderer) and in the lesson editor
// (src/editor/questionNumbering.ts), so both show the same numbers. It is decided the same way as on
// paper (src/lib/worksheet.ts): 1, 2… in reading order, one number per matching row; a question alone
// in a numbered line takes the line's number, two or more in one numbered line are its a, b, c; and a
// task with one question needs no number.

export const NUMBERED_TYPES = ['gap', 'mcq', 'choice', 'match', 'dropgap', 'order', 'writing', 'pq', 'clock', 'calendar'];
const LETTERS = 'abcdefghijklmnop';

// A clock that only shows a time, or a calendar to read, is something to read, not a question.
export const readOnlyClock = (n: JSONContent) => (n.type === 'clock' && n.attrs?.mode === 'show') || (n.type === 'calendar' && (n.attrs?.mode ?? 'read') === 'read');

export type QuestionNumbers = {
  numbers: Record<string, number>; // each question's number (a matching block's first row)
  listed: Set<string>; // questions that show no number of their own
  subOf: Record<string, string>; // a, b… for questions sharing a numbered line
  hasExample: boolean;
  count: number; // how many numbers were used
};

/** `cards`: which cards of a random pick count (learners: only those drawn). By default, all of them. */
export function numberQuestions(content: JSONContent | null | undefined, { asExample = false, cards }: { asExample?: boolean; cards?: (node: JSONContent) => Iterable<number> } = {}): QuestionNumbers {
  let n = 0;
  const numbers: Record<string, number> = {};
  const listed = new Set<string>();
  const subOf: Record<string, string> = {};
  let hasExample = false;
  // line: the questions of the numbered line being read, if any.
  const walk = (node: JSONContent, inOl: boolean, line?: string[]) => {
    if (node.type === 'listItem' && inOl) {
      const ids: string[] = [];
      node.content?.forEach((c) => walk(c, false, ids));
      if (ids.length === 1) listed.add(ids[0]);
      else if (ids.length > 1) ids.forEach((qid, k) => (subOf[qid] = LETTERS[k % LETTERS.length]));
      return;
    }
    const childOl = node.type === 'orderedList' ? true : node.type === 'bulletList' ? false : inOl;
    if (node.type === 'randomPick' && cards) {
      for (const i of cards(node)) if (node.content?.[i]) walk(node.content[i], childOl, line);
      return;
    }
    if (node.attrs?.example && NUMBERED_TYPES.includes(node.type ?? '')) hasExample = true;
    if (node.attrs?.id && !node.attrs.example && NUMBERED_TYPES.includes(node.type ?? '') && !(node.type === 'pq' && node.attrs.kind === 'speaking') && !readOnlyClock(node)) {
      numbers[node.attrs.id] = asExample ? 0 : n + 1;
      if (!asExample) n += node.type === 'match' ? Math.max(1, (node.attrs.left ?? node.attrs.pairs ?? []).length) : node.type === 'pq' && node.attrs.kind === 'matching' ? Math.max(1, (node.attrs.data?.statements ?? []).length) : 1;
      line?.push(node.attrs.id);
    }
    node.content?.forEach((c) => walk(c, childOl, line));
  };
  if (content) walk(content, false);
  // One question in the whole task: nothing to tell apart, so no number.
  const numbered = Object.keys(numbers);
  if (!asExample && !hasExample && numbered.length === 1 && n === 1 && !subOf[numbered[0]]) listed.add(numbered[0]);
  return { numbers, listed, subOf, hasExample, count: n };
}

/** What a question shows as its number: '' for none, a letter, or its number. */
export const questionLabel = (q: QuestionNumbers, id: string) => (q.listed.has(id) ? '' : q.subOf[id] ?? String(q.numbers[id] ?? ''));

// A question whose options are listed under it (true or false, circles) has its number at the start of
// its sentence. A paragraph may hold only those options: then the number goes on the sentence before.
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
  const pair = (node: JSONContent) => {
    const children = node.content ?? [];
    children.forEach((child, index) => {
      const id = loneStackedChoice(child);
      const previous = children[index - 1];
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
