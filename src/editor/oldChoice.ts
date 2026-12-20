import type { JSONContent } from '@tiptap/react';

// The older multiple-choice block (`mcq`: a question line and its options) can't be added any more.
// When a lesson opens for editing it becomes today's multiple choice, as a list: the question becomes
// the words of the line, the choice keeps the same id, options, right answer, example, help and
// formatting, so learners' answers to it still show and are marked the same way (the answer key is
// `mcq` for both). Nothing else in the task changes.

const lineOf = (a: Record<string, unknown>): JSONContent[] => {
  // The question's words with their marks, when it has them; else its plain words.
  const rich = (a.richWords as Record<string, JSONContent> | null | undefined)?.prompt;
  const prompt = String(a.prompt ?? '');
  const paras = rich?.content?.filter((p) => p.type === 'paragraph') ?? [];
  const words = paras.map((p) => p.content ?? []);
  const text = words.flat().map((n) => n.text ?? '').join('');
  if (words.length && text.trim() === prompt.trim()) return words.flatMap((w, i) => (i ? [{ type: 'hardBreak' }, ...w] : w));
  return prompt.trim() ? [{ type: 'text', text: prompt.trim() }] : [];
};

export function choiceFromMcq(node: JSONContent): JSONContent {
  const a = { ...(node.attrs ?? {}) } as Record<string, unknown>;
  const line = lineOf(a);
  delete a.prompt;
  const rich = a.richWords as Record<string, JSONContent> | null | undefined;
  if (rich && 'prompt' in rich) {
    const rest = Object.fromEntries(Object.entries(rich).filter(([k]) => k !== 'prompt'));
    a.richWords = Object.keys(rest).length ? rest : null;
  }
  const choice = { type: 'choice', attrs: { ...a, options: Array.isArray(a.options) ? a.options : [], correct: a.correct ?? -1, multi: !!a.multi, display: 'radio' } };
  return { type: 'paragraph', content: [...line, ...(line.length ? [{ type: 'text', text: ' ' }] : []), choice] };
}

/** The task with every older multiple-choice block made today's multiple choice. */
export function upgradeOldChoices(doc: JSONContent): JSONContent {
  const walk = (n: JSONContent): JSONContent => (n.type === 'mcq' ? choiceFromMcq(n) : n.content ? { ...n, content: n.content.map(walk) } : n);
  return walk(doc);
}

/** Whether the task has any older multiple-choice block. */
export const hasOldChoices = (doc: JSONContent): boolean => doc.type === 'mcq' || !!doc.content?.some(hasOldChoices);
