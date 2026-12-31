import type { JSONContent } from '@tiptap/react';
import type { AnswerKey } from '../../lib/questions';
import { mergeKey } from '../../lib/questions';
import { mergeTask, printOf, type Words } from '../../lib/taskMerge';

// A task as AI hands it over, and how it goes into the task that is open: the teacher's own page with only what
// changed put in, so what somebody else wrote meanwhile stays. Plain code, tested in test/task-line.test.mjs.

export type TaskPage = { title: string; instructions: string; content: JSONContent; key?: AnswerKey; notes?: string; activities?: Record<string, JSONContent> };

/** The task with its answers and its activities in it, as the editor has it. */
export const fullContent = ({ content, key, activities }: TaskPage): JSONContent =>
  mergeKey(content, { ...key, ...Object.fromEntries(Object.entries(activities ?? {}).map(([id, node]) => [id, { kind: 'activity' as const, node }])) } as AnswerKey);

const plain = (n: JSONContent): string => n.type === 'text' ? n.text ?? '' : n.type === 'hardBreak' ? '\n' : (n.content ?? []).map(plain).join(n.type === 'doc' ? '\n' : '');
/** The instruction's own look (bold words, a link) stays when the change is inside one stretch of its text; if not, the
 *  instruction is plain words again. */
export function instrWith(doc: JSONContent | null | undefined, from: string, to: string): JSONContent | null {
  if (!doc || from === to) return doc ?? null;
  if (plain(doc).trim() !== from.trim()) return null;
  let head = 0, tail = 0;
  const lead = plain(doc).indexOf(from.trim()) - from.indexOf(from.trim());
  while (head < from.length && head < to.length && from[head] === to[head]) head++;
  while (tail < from.length - head && tail < to.length - head && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
  const start = head + lead, end = from.length - tail + lead, fresh = to.slice(head, to.length - tail);
  let at = 0, done = false;
  const walk = (n: JSONContent, last: boolean): JSONContent => {
    if (n.type !== 'text') {
      const kids = n.content?.map((c, i, a) => { const out = walk(c, last && i === a.length - 1); if (n.type === 'doc' && i < a.length - 1) at++; return out; });
      if (n.type === 'hardBreak') at++;
      return kids ? { ...n, content: kids.filter((c) => c.type !== 'text' || c.text) } : n;
    }
    const text = n.text ?? '', here = at; at += text.length;
    if (done || start < here || end > at || start === at && !last && start !== end) return n;
    done = true;
    return { ...n, text: text.slice(0, start - here) + fresh + text.slice(end - here) };
  };
  const out = walk(doc, true);
  return done && plain(out).trim() === to.trim() ? out : null;
}

/** The open task with the change in it; null when somebody has changed the same part since, and nothing is decided here. */
export function withChange(now: Words, from: TaskPage, to: TaskPage, norm: (c: JSONContent) => JSONContent): Words | null {
  const doc = now.instrDoc ?? null, was: Words = { title: from.title, instructions: from.instructions, instrDoc: doc, content: fullContent(from) };
  const theirs: Words = { title: to.title, instructions: to.instructions, instrDoc: from.instructions === to.instructions ? doc : now.instructions === from.instructions ? instrWith(doc, from.instructions, to.instructions) : null, content: fullContent(to) };
  // The instruction as it stands now is the teacher's, whatever its look was when our server read it.
  if (now.instructions !== from.instructions) was.instrDoc = null;
  const merged = mergeTask(was, now, theirs, norm);
  return merged.clash.length ? null : merged.mine;
}
export const samePage = (a: TaskPage, b: TaskPage) => printOf([a.title, a.instructions, fullContent(a)]) === printOf([b.title, b.instructions, fullContent(b)]);

/** The page with the questions marked that got an answer: their words are the same, so a comparison finds nothing. */
export function withNewAnswers(content: JSONContent, ids: ReadonlySet<string>): JSONContent {
  const INLINE = ['paragraph', 'heading', 'dialogueLine'];
  const walk = (n: JSONContent, line: boolean): JSONContent => {
    if (n.attrs?.id && ids.has(String(n.attrs.id))) return { type: 'aiLive', attrs: { k: 'fresh', s: 'past', i: 0, ...(line ? {} : { block: true }) }, content: [n] };
    return n.content ? { ...n, content: n.content.map((c) => walk(c, INLINE.includes(n.type ?? ''))) } : n;
  };
  return walk(content, false);
}
export const newAnswers = (from: TaskPage, to: TaskPage) => new Set(Object.keys(to.key ?? {}).filter((id) => printOf(to.key![id]) !== printOf(from.key?.[id])));

const bare = (n: JSONContent): boolean => ['paragraph', 'listItem', 'orderedList', 'bulletList'].includes(n.type ?? '') && (n.content ?? []).every(bare);
/** Without the empty lines at the end, where the next words go: they are neither new nor taken away. */
export function withoutTail(content: JSONContent): JSONContent {
  const kids = [...(content.content ?? [])];
  while (kids.length > 1 && bare(kids.at(-1)!)) kids.pop();
  const last = kids.at(-1);
  if (last && ['orderedList', 'bulletList', 'subTask'].includes(last.type ?? '')) kids[kids.length - 1] = withoutTail(last);
  return { ...content, content: kids };
}
/** Every answer a gap takes, so the teacher sees all of them before keeping the task. */
export const shownAnswers = (key: AnswerKey): AnswerKey => Object.fromEntries(Object.entries(key).map(([id, k]) => [id, k.kind === 'gap' && k.answers.length > 1 ? { ...k, answers: [k.answers.join(' / ')] } : k]));
