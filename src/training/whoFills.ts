// Who fills in each question on a training form. The trainee does, unless the form names it in `trainer`. The trainer
// answers on the trainee's work (AnswerWindow in LivePanel.tsx): what they write is private until Done (markDrafts.ts),
// then it is `fields` on the mark for the form, which the trainee can read and never write. A trainee's own answer is
// never read for a trainer's question. The server reads this file too (scripts/sync-learning-core.mjs).
import type { JSONContent } from '@tiptap/react';
import { DEVELOPMENT_FORMS, OBSERVE_CRITERIA, type TTFormDef, type TTKind } from './developmentForms';

export type FormAttrs = { kind?: TTKind; mode?: string; def?: TTFormDef | null; trainer?: string[] | null };

export const CRITERION_IDS = OBSERVE_CRITERIA.flatMap((g) => g.items.map((c) => c.id));
const OWN: Partial<Record<TTKind, string[]>> = {
  analysis: ['target', 'context', 'meaning', 'form', 'pron', 'appropriacy', 'ccqs', 'problems'],
  plan: ['aim', 'subaims', 'level', 'assume', 'stages'],
  observe: ['who', 'by', 'when', ...CRITERION_IDS, 'strengths', 'actions'],
};
/** A new observation form: the trainee says whose lesson it was and when, and the trainer writes the rest. */
export const OBSERVER_FILLS = ['by', ...CRITERION_IDS, 'strengths', 'actions'];

/** The form's questions, in order. A loop input asks nothing. */
export const formQuestions = (a: FormAttrs): string[] => {
  const kind = a.kind ?? 'analysis';
  return kind === 'custom' ? (a.def?.fields ?? []).map((f) => f.id) : OWN[kind] ?? (DEVELOPMENT_FORMS[kind]?.fields ?? []).map((f) => f.id);
};
/** The question a saved field belongs to: a criterion has a rating and evidence, and a plan's stages are one question. */
export const questionOfField = (kind: TTKind | undefined, key: string): string =>
  kind === 'observe' ? key.replace(/^[rc]\./, '') : kind === 'plan' && (key === 'n' || /^s\d+\./.test(key)) ? 'stages' : key;

/** The questions the trainer fills in. A form trainees only read has none. */
export function trainerQuestions(a: FormAttrs): string[] {
  const theirs = Array.isArray(a.trainer) ? a.trainer : [];
  return a.mode === 'complete' && theirs.length ? formQuestions(a).filter((id) => theirs.includes(id)) : [];
}
/** Whether there is anything on the form for the trainee to write. */
export const asksTrainee = (a: FormAttrs) => { const mine = trainerQuestions(a).length; return !mine || mine < formQuestions(a).length; };

/** Saved fields of the trainer's questions, or of the trainee's. */
export const fieldsOf = (a: FormAttrs, fields: Record<string, string> | null | undefined, who: 'trainer' | 'trainee'): Record<string, string> => {
  const theirs = new Set(trainerQuestions(a));
  return Object.fromEntries(Object.entries(fields ?? {}).filter(([k]) => theirs.has(questionOfField(a.kind, k)) === (who === 'trainer')));
};

/** The forms in a task with questions for the trainer. */
export function trainerForms(content: JSONContent | null | undefined): string[] {
  const out: string[] = [];
  const walk = (n: JSONContent) => {
    if (n.type === 'tt' && n.attrs?.id && trainerQuestions(n.attrs as FormAttrs).length) out.push(String(n.attrs.id));
    n.content?.forEach(walk);
  };
  if (content) walk(content);
  return out;
}
