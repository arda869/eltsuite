import type { JSONContent } from '@tiptap/react';
import { isQuestion } from '../../lib/questions';

// What the question window (AskQuestion.tsx) knows about its questions, without drawing anything.

/** One question being written. Each kind keeps what was written in it, so changing the kind and changing back loses nothing. */
export type AskOne = { id: string; kind: string; kinds: Record<string, { doc: JSONContent; /** As it was before anything was written (`plain`). */ blank?: string }> };
export type AskDraft = { qs: AskOne[]; at: number; share: boolean };

const words = (n?: JSONContent | null): string => (!n ? '' : n.type === 'text' ? n.text ?? '' : (n.content ?? []).map(words).join(''));
const isEmptyLine = (n: JSONContent) => n.type === 'paragraph' && !n.content?.length;

/** A question's JSON to compare: its ids are new every time. */
export const plain = (doc: JSONContent) => JSON.stringify(doc, (k, v) => (k === 'id' ? undefined : v));
/** Something was written in this kind of the question. */
export const wroteIn = (k?: { doc: JSONContent; blank?: string }) => !!k?.blank && plain(k.doc) !== k.blank;
/** Something was written in the question, in any kind. */
export const wrote = (q: AskOne) => Object.values(q.kinds).some(wroteIn);

/** The words above a question, for the same question in another kind: only lines with no question of their own. */
export function stemOf(doc?: JSONContent): JSONContent[] {
  const first = doc?.content?.[0];
  const asks = (n: JSONContent): boolean => isQuestion(n) || (n.content ?? []).some(asks);
  return first?.type === 'paragraph' && words(first).trim() && !asks(first) ? [first] : [];
}

/** The question as it is sent: no empty lines above or below it. */
export function trimmed(doc: JSONContent): JSONContent[] {
  const lines = [...(doc.content ?? [])];
  while (lines.length && isEmptyLine(lines[0])) lines.shift();
  while (lines.length && isEmptyLine(lines[lines.length - 1])) lines.pop();
  return lines;
}

/** What a question still needs before it can be answered, in words for whoever is writing it; '' when nothing. */
export function missingIn(doc: JSONContent, kind = ''): string {
  let found = 0, says = '';
  const need = (w: string) => { says ||= w; };
  const walk = (n: JSONContent) => {
    if (isQuestion(n)) {
      found++;
      const a = n.attrs ?? {}, open = !!a.noCorrectAnswer;
      if (n.type === 'choice') {
        const options = ((a.options ?? []) as string[]).map((o) => o.trim()), right = (Array.isArray(a.correct) ? a.correct : [a.correct]) as number[];
        if (options.filter(Boolean).length < 2) need('Write at least two options.');
        else if (!open && !right.some((i) => i >= 0 && options[i])) need('Mark the right answer. If there isn’t one, tick “No correct answer” in the settings.');
      } else if (n.type === 'gap') { if (!open && !((a.answers ?? []) as string[]).some((x) => x.trim())) need('Write the answer in each gap.'); }
      else if (n.type === 'dropgap') { if (!open && !String(a.answer ?? '').trim()) need('Write the answer in each gap.'); }
      else if (n.type === 'match') { if (((a.pairs ?? []) as { left: string; right: string }[]).filter((p) => p.left.trim() && p.right.trim()).length < 2) need('Write at least two pairs.'); }
      else if (n.type === 'order') { if (String(a.sentence ?? '').trim().split(/\s+/).length < 2) need('Write the sentence to put in order.'); }
    }
    n.content?.forEach(walk);
  };
  walk(doc);
  return found ? says : kind === 'dropdown' ? 'Add a choice first.' : IN_SENTENCE.includes(kind) ? 'Add a gap first.' : 'Add a question first.';
}

/** The kinds that stand in a sentence: the sentence is written first, then the gap goes in it. */
export const IN_SENTENCE = ['gap', 'drop', 'dropdown'];
