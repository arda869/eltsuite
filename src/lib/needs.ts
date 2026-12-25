// What in a class is waiting for the teacher: work to mark and corrections to look at.
// Only type imports here, so the rules can be tested in Node without a browser.
import type { AnswerDoc, Correction, Mark } from './tasks';
import type { Item } from './classes';

export type NeedsAnswer = Pick<AnswerDoc, 'taskId' | 'itemId' | 'learnerId' | 'checked' | 'examSubmittedMs'> & {
  marks?: Record<string, Partial<Mark> | null | undefined>;
  corrections?: Record<string, Partial<Correction> | null | undefined>;
  // Long answers to read, kept by the assessment service when the learner checks.
  toMark?: string[];
  // True while something on this answer waits for the teacher. The Classes list asks
  // for these answers only.
  waiting?: boolean;
};
export type NeedsItem = Pick<Item, 'id' | 'type'> & { examReleased?: boolean };
export type Needs = { mark: number; corrections: number };

export const EXAM_MARKER = '__exam__';

export const isMarked = (m: Partial<Mark> | null | undefined) => m?.score != null;

const resubmitted = (a: Pick<NeedsAnswer, 'corrections'>) =>
  Object.values(a.corrections ?? {}).filter((c) => c?.status === 'resubmitted').length;

// The flag the service and the teacher's marking keep on each answer.
export function waitingFlag(a: Pick<NeedsAnswer, 'toMark' | 'marks' | 'corrections'>): boolean {
  return (a.toMark ?? []).some((id) => !isMarked(a.marks?.[id])) || resubmitted(a) > 0;
}

// What one answer asks of the teacher. A handed-in exam waits until its results are released.
// An answer to a lesson that has gone asks nothing.
export function answerNeeds(a: NeedsAnswer, item: NeedsItem | null | undefined): { mark: boolean; corrections: number } {
  if (!item) return { mark: false, corrections: 0 };
  if (a.taskId === EXAM_MARKER) return { mark: !!a.examSubmittedMs && item.type === 'exam' && !item.examReleased, corrections: 0 };
  return { mark: !!a.checked && (a.toMark ?? []).some((id) => !isMarked(a.marks?.[id])), corrections: resubmitted(a) };
}

// Whether the stored flag should change: true or false to write, null to leave it.
export function waitingChange(a: NeedsAnswer, item: NeedsItem | null | undefined): boolean | null {
  if (!item) return null;
  const n = answerNeeds(a, item);
  const now = n.mark || n.corrections > 0;
  return now === !!a.waiting ? null : now;
}

// A handed-in exam with writing to mark is one piece of work: the writing, not the hand-in as well.
const withWriting = (answers: NeedsAnswer[], itemOf: (id: string) => NeedsItem | undefined) =>
  new Set(answers.filter((a) => a.taskId !== EXAM_MARKER && answerNeeds(a, itemOf(a.itemId)).mark).map((a) => `${a.itemId}_${a.learnerId}`));

const byId = (items: NeedsItem[] | Record<string, NeedsItem>) =>
  Array.isArray(items) ? Object.fromEntries(items.map((i) => [i.id, i])) as Record<string, NeedsItem> : items;

// Pieces of work to mark (one per learner per task) and corrections sent back, for a class.
export function classNeeds(answers: NeedsAnswer[], items: NeedsItem[] | Record<string, NeedsItem>): Needs {
  const all = byId(items);
  const out: Needs = { mark: 0, corrections: 0 }, writing = withWriting(answers, (id) => all[id]);
  for (const a of answers) {
    const n = answerNeeds(a, all[a.itemId]);
    if (n.mark && !(a.taskId === EXAM_MARKER && writing.has(`${a.itemId}_${a.learnerId}`))) out.mark++;
    out.corrections += n.corrections;
  }
  return out;
}

// The same for one lesson, with the first task that waits, so a link can open it there.
export function itemNeeds(answers: NeedsAnswer[], item: NeedsItem): Needs & { taskId: string | null } {
  const out: Needs & { taskId: string | null } = { mark: 0, corrections: 0, taskId: null };
  const mine = answers.filter((a) => a.itemId === item.id), writing = withWriting(mine, () => item);
  for (const a of mine) {
    const n = answerNeeds(a, item);
    if (n.mark && !(a.taskId === EXAM_MARKER && writing.has(`${a.itemId}_${a.learnerId}`))) out.mark++;
    out.corrections += n.corrections;
    if ((n.mark || n.corrections) && !out.taskId && a.taskId !== EXAM_MARKER) out.taskId = a.taskId;
  }
  return out;
}

// "2 to mark", "1 correction". Nothing when nothing waits. `label` is the words after the number.
export type NeedLabel = { kind: 'mark' | 'corrections' | 'join'; n: number; label: string; text: string };
export function needsLabels(n: Partial<Needs> & { join?: number }): NeedLabel[] {
  const out: NeedLabel[] = [];
  const add = (kind: NeedLabel['kind'], count: number | undefined, label: string) => {
    if (count) out.push({ kind, n: count, label, text: `${count} ${label}` });
  };
  add('mark', n.mark, 'to mark');
  add('corrections', n.corrections, n.corrections === 1 ? 'correction' : 'corrections');
  add('join', n.join, n.join === 1 ? 'request to join' : 'requests to join');
  return out;
}
