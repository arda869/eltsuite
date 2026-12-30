import type { JSONContent } from '@tiptap/react';
import type { AnswerKey, Responses } from './questions';
import { highlightText, packAnswerText, packChosen } from './pack';

/** One question in a task. */
export const questionNode = (n: JSONContent | null, qid: string): JSONContent | undefined => { if (!n || n.attrs?.id === qid) return n ?? undefined; for (const c of n.content ?? []) { const got = questionNode(c, qid); if (got) return got; } return undefined; };

// Text for a question and its key, for the review card.
export function textFor(content: JSONContent | null, qid: string, key: AnswerKey, r: Responses[string]) {
  let node: JSONContent | undefined;
  let para: JSONContent | undefined;
  const walk = (n: JSONContent, parent?: JSONContent) => {
    if (n.attrs?.id === qid) {
      node = n;
      para = parent;
    }
    n.content?.forEach((c) => walk(c, n.type === 'paragraph' ? n : parent));
  };
  if (content) walk(content);
  const asked = ['gap', 'dropgap'];
  // An in-line choice shows its options (“They go / goes home”); options in a list are not part of the sentence.
  const plain = (n?: JSONContent): string => (!n ? '' : n.type === 'choice' ? (n.attrs?.display === 'dropdown' ? ` ${((n.attrs.options ?? []) as string[]).filter((o) => o.trim()).join(' / ')} ` : '') : (n.text ?? '') + (n.content ?? []).map(plain).join('') + (asked.includes(n.type ?? '') ? ' ____ ' : ''));
  // The options can stand under their question, in a paragraph of their own: the question is the one before it.
  const before = (n: JSONContent): JSONContent | undefined => {
    const at = para ? (n.content ?? []).indexOf(para) : -1;
    if (at > 0) return n.content![at - 1];
    for (const c of n.content ?? []) { const got = before(c); if (got) return got; }
    return undefined;
  };
  const question = () => { const own = plain(para).replace(/\s+/g, ' ').trim(); if (own || !content) return own; const above = before(content); return above && ['paragraph', 'heading'].includes(above.type ?? '') ? plain(above).replace(/\s+/g, ' ').trim() : ''; };
  const e = key[qid];
  const a = node?.attrs ?? {};
  let prompt = '';
  let answer = '';
  switch (e?.kind) {
    case 'gap':
    case 'drop':
      prompt = plain(para).trim();
      answer = e.kind === 'gap' ? e.answers[0] ?? '' : e.answer;
      break;
    case 'mcq':
      prompt = (a.prompt as string) || question();
      answer = (a.options ?? [])[e.correct] ?? '';
      break;
    case 'multi':
      prompt = (a.prompt as string) || question();
      answer = e.correct.map((i) => (a.options ?? [])[i]).join(', ');
      break;
    case 'order':
      prompt = 'Put the words in order: ' + (a.words ?? []).join(' / ');
      answer = e.answer;
      break;
    case 'match':
      prompt = 'Match: ' + (a.left ?? []).join(', ');
      answer = e.map.map((m, i) => `${(a.left ?? [])[i]} → ${(a.right ?? [])[m]}`).join('; ');
      break;
    case 'pack':
      prompt = a.data?.first || a.data?.instruction || (a.data?.toks && highlightText(a.data)) || a.data?.text?.slice?.(0, 120) || 'Question';
      answer = packAnswerText(e, a.data ?? {});
      break;
  }
  const wrong = e?.kind === 'match' && Array.isArray(r) ? (r as number[]).map((k, i) => (k >= 0 ? `${(a.left ?? [])[i]} → ${(a.right ?? [])[k]}` : '')).filter(Boolean).join('; ')
    : e?.kind === 'pack' ? packChosen(e.t, a.data ?? {}, r)
    : Array.isArray(r) ? r.map((i) => (typeof i === 'number' && a.options ? a.options[i] : i)).join(', ') : typeof r === 'number' && a.options ? String(a.options[r] ?? r) : typeof r === 'object' && r ? '' : String(r ?? '');
  return { prompt: prompt.slice(0, 240), answer: answer.slice(0, 240), wrong: wrong.slice(0, 120) };
}
