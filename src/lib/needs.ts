// What in a class is waiting for the teacher: work to mark and corrections to look at.
// Only type imports here, so the rules can be tested in Node without a browser.
import type { AnswerDoc, Correction, Mark } from './tasks';
import type { Item } from './classes';

export type NeedsAnswer = Pick<AnswerDoc, 'taskId' | 'itemId' | 'learnerId' | 'checked' | 'examSubmittedMs' | 'examHeld'> & { learnerUid?: string;
  marks?: Record<string, Partial<Mark> | null | undefined>;
  corrections?: Record<string, Partial<Correction> | null | undefined>;
  // Long answers to read, kept by the assessment service when the learner checks.
  toMark?: string[];
  // True while something on this answer waits for the teacher. The Classes list asks
  // for these answers only.
  waiting?: boolean;
  responses?: unknown;
  shared?: AnswerDoc['shared'];
};
/** Work a group checked together is one piece of work, however many learners have it. Nothing for a learner's own. */
export const groupKey = (a: Pick<NeedsAnswer, 'taskId' | 'checked' | 'shared'>) => (a.checked && a.shared?.done && a.shared.copy.startsWith('g-') ? `${a.taskId}|${a.shared.copy}|${a.shared.done}|${a.shared.print}` : null);
/** Everyone's copy of that one piece of work, this one first. Work put right by one learner since then is theirs alone. */
export function groupWork<T extends NeedsAnswer>(answers: T[], a: T): T[] {
  const key = groupKey(a), text = JSON.stringify(a.responses);
  return key ? [a, ...answers.filter((x) => x !== a && (x.learnerId !== a.learnerId || x.taskId !== a.taskId) && groupKey(x) === key && JSON.stringify(x.responses) === text)] : [a];
}
const oncePerGroup = () => { const seen = new Set<string>(); return (a: NeedsAnswer) => { const k = groupKey(a); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; }; };
export type NeedsItem = Pick<Item, 'id' | 'type'> & { exam?: Item['exam']; examReleased?: boolean; work?: Item['work']; givenPdf?: Item['givenPdf'] };
/** The self-practice task with No checking that this answer is in: nobody presses a button there, so it is never `checked`.
 *  A PDF each learner writes on isn't one: it has Hand in. */
export const savedUnit = (a: Pick<NeedsAnswer, 'taskId' | 'checked'>, item: NeedsItem | null | undefined) =>
  a.checked || !item?.work || item.givenPdf || item.work.of !== item.id || (item.type !== 'practice' && item.type !== 'homework') ? undefined : item.work.units.find((u) => !!u.own && u.t.includes(a.taskId));
/** `mark`: work to read and mark, the same pieces as Reports → To mark. `exams` and `tests`: handed in, with nothing to mark by hand,
 * and the results aren’t released yet. One count, for Home, Classes, a class and its lessons. */
export type Needs = { mark: number; corrections: number; exams?: number; tests?: number };
/** Exams and tests whose results wait to be released, in words after their number. */
export const heldWord = (n: Pick<Needs, 'exams' | 'tests'>) => { const { exams = 0, tests = 0 } = n, one = exams + tests === 1; return tests && exams ? 'tests and exams' : `${tests ? 'test' : 'exam'}${one ? '' : 's'}`; };
export const heldCount = (n: Pick<Needs, 'exams' | 'tests'>) => (n.exams ?? 0) + (n.tests ?? 0);

export const EXAM_MARKER = '__exam__';

/** Where a whole copy is marked rather than one answer: the pen's own place among a learner's answers (src/pdf/given). */
export const COPY = '_pen';
/** When a learner's copy of a PDF was given back with the teacher's pen on it, or 0. */
export const copyBackAt = (a: { marks?: Record<string, Partial<Mark> | null | undefined> } | null | undefined) => a?.marks?.[COPY]?.at ?? 0;
/** The marks once a copy has been given back: everything on it counts as looked at, and a mark or comment already there stays. */
export function copyBackMarks(marks: Record<string, Mark>, toMark: string[] | undefined, by: { by?: string }, at: number): Record<string, Mark> {
  const out = { ...marks };
  for (const id of toMark ?? []) if (!isMarked(out[id])) out[id] = { ...(out[id] ?? { score: null, comment: '' }), given: true, ...by };
  return { ...out, [COPY]: { score: null, comment: '', given: true, at, ...by } };
}

export const isMarked = (m: Partial<Mark> | null | undefined) => m?.score != null || !!m?.given;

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
  if (a.taskId === EXAM_MARKER) return { mark: !!a.examSubmittedMs && item.type === 'exam' && (!item.examReleased || !!a.examHeld), corrections: 0 };
  // With No checking, `toMark` is there once the learner has finished the task (waitingSync.ts).
  return { mark: (!!a.checked || !!savedUnit(a, item)) && (a.toMark ?? []).some((id) => !isMarked(a.marks?.[id])), corrections: resubmitted(a) };
}

type Sent = { id: string; name?: string; secs?: number };
/** One question’s files that wait for the teacher. `say`: they are tries at a pronunciation practice (src/pronunciation). */
export type FilesWaiting = { qid: string; files: Sent[]; say: boolean; again: boolean };
/** What was sent as files in one answer and still waits, one for each question. A recording waits until the newest one has been
 * answered, whatever was sent before it. */
export function filesWaiting(a: NeedsAnswer): FilesWaiting[] {
  const ids = new Set([...(a.toMark ?? []), ...Object.keys(a.corrections ?? {}).filter((id) => a.corrections![id]?.status === 'resubmitted')]);
  return [...ids].flatMap((qid) => {
    const files = (a.responses as Record<string, { files?: Sent[] } | undefined> | undefined)?.[qid]?.files ?? [], say = typeof files[0]?.secs === 'number';
    if (!files.length) return [];
    const back = a.corrections?.[qid]?.status === 'resubmitted';
    if (say ? a.marks?.[qid]?.say?.some((b) => b.file === files.at(-1)!.id) : isMarked(a.marks?.[qid]) && !back) return [];
    return !back && isMarked(a.marks?.[qid]) ? [] : [{ qid, files, say, again: say && files.length > 1 }];
  });
}
/** Where a recording is listened to and answered: the page for its practice, open at this learner. */
export const sayPage = (classId: string, a: Pick<NeedsAnswer, 'itemId' | 'taskId'> & { learnerUid?: string }, qid: string) => `/language-feedback/recordings/${classId}/${a.itemId}/${a.taskId}/${qid}${a.learnerUid ? `?of=${a.learnerUid}` : ''}`;
/** The practice in this work, when its recordings are all that waits in it. */
export function onlySay(a: NeedsAnswer): string | null {
  const waits = [...(a.toMark ?? []).filter((id) => !isMarked(a.marks?.[id])), ...Object.keys(a.corrections ?? {}).filter((id) => a.corrections![id]?.status === 'resubmitted')], say = filesWaiting(a).filter((x) => x.say).map((x) => x.qid);
  return waits.length && waits.every((id) => say.includes(id)) ? say[0] : null;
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

/** Adds one answer’s needs up. */
function addUp(out: Needs, a: NeedsAnswer, n: { mark: boolean; corrections: number }, writing: Set<string>, once: (a: NeedsAnswer) => boolean, item: NeedsItem | undefined) {
  if (n.mark && a.taskId === EXAM_MARKER) { if (!writing.has(`${a.itemId}_${a.learnerId}`)) { const k = item?.exam?.test ? 'tests' : 'exams'; out[k] = (out[k] ?? 0) + 1; } }
  else if (n.mark && once(a)) out.mark++;
  out.corrections += n.corrections;
}

const byId = (items: NeedsItem[] | Record<string, NeedsItem>) =>
  Array.isArray(items) ? Object.fromEntries(items.map((i) => [i.id, i])) as Record<string, NeedsItem> : items;

// Pieces of work to mark (one per learner per task) and corrections sent back, for a class.
export function classNeeds(answers: NeedsAnswer[], items: NeedsItem[] | Record<string, NeedsItem>): Needs {
  const all = byId(items);
  const out: Needs = { mark: 0, corrections: 0 }, once = oncePerGroup(), writing = withWriting(answers, (id) => all[id]);
  for (const a of answers) addUp(out, a, answerNeeds(a, all[a.itemId]), writing, once, all[a.itemId]);
  return out;
}

// The same for one lesson, with the first task that waits, so a link can open it there.
export function itemNeeds(answers: NeedsAnswer[], item: NeedsItem): Needs & { taskId: string | null } {
  const out: Needs & { taskId: string | null } = { mark: 0, corrections: 0, taskId: null };
  const mine = answers.filter((a) => a.itemId === item.id), writing = withWriting(mine, () => item), once = oncePerGroup();
  for (const a of mine) {
    const n = answerNeeds(a, item);
    addUp(out, a, n, writing, once, item);
    if ((n.mark || n.corrections) && !out.taskId && a.taskId !== EXAM_MARKER) out.taskId = a.taskId;
  }
  return out;
}

// "2 to mark", "1 correction", "3 exams to release". Nothing when nothing waits. `label` is the words after the number.
export type NeedLabel = { kind: 'mark' | 'corrections' | 'exams' | 'tests' | 'join'; n: number; label: string; text: string };
export function needsLabels(n: Partial<Needs> & { join?: number }): NeedLabel[] {
  const out: NeedLabel[] = [];
  const add = (kind: NeedLabel['kind'], count: number | undefined, label: string) => {
    if (count) out.push({ kind, n: count, label, text: `${count} ${label}` });
  };
  add('mark', n.mark, 'to mark');
  add('corrections', n.corrections, n.corrections === 1 ? 'correction' : 'corrections');
  add('tests', n.tests, n.tests === 1 ? 'test to release' : 'tests to release');
  add('exams', n.exams, n.exams === 1 ? 'exam to release' : 'exams to release');
  add('join', n.join, n.join === 1 ? 'request to join' : 'requests to join');
  return out;
}
