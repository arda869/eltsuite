// The plain rules for a handed-in exam's results, with nothing of the app in them, so they can be tested in Node.
import { minutesFor, type ExtraTime } from '../../functions/learning/extra-time.js';
import type { AnswerDoc, Mark } from './tasks';
import type { ExamRun } from './exam';

/** What teachers gave by hand on one task of an exam, until its results are released. */
export type Given = Pick<AnswerDoc, 'marks' | 'corrections'>;
/** `classes/{id}/examMarks/{scope}_{uid}`: the scores are written by the server, `given` by the class's teachers. Only
 *  they can read it. `apart`: marks given by hand are kept here and not on the answers. */
export type ExamMarks = {
  scope: string; learnerUid: string; learnerId: string; itemId: string; submittedMs?: number; released?: boolean; apart?: boolean;
  given?: Record<string, Given>;
  tasks?: Record<string, Pick<AnswerDoc, 'score' | 'total' | 'toMark' | 'ungradedIds' | 'blank'>>;
};
const GRACE_MS = 60_000; // EXAM_GRACE_MS, which can't be imported here without the app

/** One mark in two places (joinMark in functions/learning/exam-given.js): the one on the answer came later. */
export function joinMark(kept: Mark | undefined, later: Mark | undefined): Mark | undefined {
  if (!kept || !later) return later ?? kept;
  const points = later.score == null ? kept : later, max = points.max ?? kept.max ?? later.max;
  const by = later.by ?? kept.by;
  return { ...(by ? { by } : {}), score: points.score ?? null, ...(max == null ? {} : { max }), comment: later.comment?.trim() ? later.comment : kept.comment ?? '', ...(points.crit ? { crit: points.crit } : {}), ...(later.given || kept.given ? { given: true } : {}), ...(later.say || kept.say ? { say: later.say ?? kept.say } : {}), ...(later.fields || kept.fields ? { fields: { ...kept.fields, ...later.fields } } : {}) };
}
export function joinGiven(kept: Given | undefined, later: Given | undefined): Required<Given> {
  const marks = { ...(kept?.marks ?? {}) };
  for (const [id, m] of Object.entries(later?.marks ?? {})) marks[id] = joinMark(marks[id], m)!;
  return { marks, corrections: { ...(kept?.corrections ?? {}), ...(later?.corrections ?? {}) } };
}
const id = (taskId: string, uid: string) => `${taskId}_${uid}`;
/** Answers with what the teachers gave by hand on an exam whose results aren't released. */
export function withGiven(answers: AnswerDoc[], marks: ExamMarks[]): AnswerDoc[] {
  const given = new Map(marks.flatMap((m) => Object.entries(m.given ?? {}).map(([taskId, g]) => [id(taskId, m.learnerUid), g] as const)));
  return given.size ? answers.map((a) => { const g = given.get(id(a.taskId, a.learnerUid)); return g ? { ...a, ...joinGiven(g, a) } : a; }) : answers;
}
/** Answers with the scores of handed-in exams, and those marks. A task left empty has no answer of its own, and gets one. */
export function withExamMarks(answers: AnswerDoc[], marks: ExamMarks[]): AnswerDoc[] {
  if (!marks.length) return answers;
  const results = new Map(marks.flatMap((m) => Object.entries(m.tasks ?? {}).map(([taskId, r]) => [id(taskId, m.learnerUid), { m, taskId, r }] as const)));
  const out = answers.map((a) => {
    const hit = results.get(id(a.taskId, a.learnerUid));
    if (!hit) return a;
    results.delete(id(a.taskId, a.learnerUid));
    // Results taken back after a release are marked again beside the exam only: the score on the answer may be an old one.
    const { blank: _blank, bothForms: _forms, ...answer } = a;
    return a.checked && hit.m.released !== false ? a : { ...answer, ...hit.r, checked: true, submittedAt: hit.m.submittedMs, ...(hit.m.released ? {} : { examHeld: true }) };
  });
  for (const { m, taskId, r } of results.values()) out.push({ learnerUid: m.learnerUid, learnerId: m.learnerId, itemId: m.itemId, taskId, responses: {}, ...r, checked: true, submittedAt: m.submittedMs });
  return withGiven(out, marks);
}

/** Whether one learner may see their results (sharedWith in functions/learning/exam-given.js). */
export const sharedWith = (released: boolean, run: Pick<ExamRun, 'held' | 'submittedMs'> | null | undefined) => released && !(run && (run.held || !run.submittedMs));

/** When an exam next needs the server: now, later (a learner's time runs out), or never (null). */
export function nextSettling(exam: { scope: string; minutes: number | null; released: boolean }, runs: ExamRun[], marks: ExamMarks[], now: number): number | null {
  const have = new Map(marks.filter((m) => m.scope === exam.scope).map((m) => [m.learnerUid, m]));
  let next: number | null = null;
  for (const run of runs) {
    if (run.scope !== exam.scope || (run.waits && !run.submittedMs)) continue;
    const m = have.get(run.uid);
    const at = run.submittedMs ? (!m || m.submittedMs !== run.submittedMs || sharedWith(exam.released, run) !== !!m.released || (!m.released && !m.apart) ? now : null)
      : exam.minutes ? run.startMs + minutesFor(exam.minutes, run.extra)! * 60_000 + GRACE_MS + 1000 : null;
    if (at !== null) next = Math.min(next ?? Infinity, Math.max(at, now));
  }
  return next;
}

/** What is asked before the results of a test go to learners. `writing`: who is taking it now. `unmarked`: pieces of work. */
export function releaseQuestion({ title, word, handedIn, writing, unmarked }: { title: string; word: 'test' | 'exam'; handedIn: number; writing: string[]; unmarked: number }): string {
  const n = writing.length, known = n > 0 && n <= 3 && writing.every(Boolean), who = known ? names(writing) : n === 1 ? '1 learner' : `${n} learners`;
  return [
    `Release the results of “${title}”?`,
    handedIn ? `${handedIn === 1 ? '1 learner has' : `${handedIn} learners have`} handed in. They can see their marks, your comments and the right answers at once.`
      : `Nobody has handed in yet. ${n ? '' : 'Learners will see the right answers as soon as they hand in.'}`.trim(),
    n ? `${who} ${n === 1 ? 'is' : 'are'} still taking the ${word}, and will see the right answers as soon as they hand in.` : '',
    unmarked ? `${unmarked === 1 ? '1 piece of work isn’t' : `${unmarked} pieces of work aren’t`} marked yet.` : '',
    'You can hide the results again, but learners may have seen them by then.',
  ].filter(Boolean).join(' ');
}

/** A time limit as the teacher typed it: nothing is no limit, and undefined is not a time. */
export function minutesFrom(typed: string): number | null | undefined {
  if (!typed.trim()) return null;
  const n = Number(typed.replace(/\D/g, ''));
  return n ? Math.min(600, n) : undefined;
}

/** Learners who are still writing and whose time would be over with this limit, when it isn't over now. */
export const cutBy = <T extends { startMs: number; submittedMs?: number | null; extra?: ExtraTime }>(runs: T[], was: number | null, next: number | null, now: number): T[] =>
  !next ? [] : runs.filter((r) => { const over = (minutes: number | null) => !!minutes && r.startMs + minutesFor(minutes, r.extra)! * 60_000 <= now; return !r.submittedMs && over(next) && !over(was); });
const names = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
/** What is asked before a new time limit hands in exams that are still being written. */
export function cutQuestion(cut: { name?: string }[], minutes: number): string {
  const one = cut.length === 1, who = cut.length <= 3 && cut.every((r) => r.name) ? names(cut.map((r) => r.name!)) : '';
  return `Change the time limit to ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}? Time will be up now for ${cut.length} ${one ? 'learner' : 'learners'}${who ? `: ${who}` : ''}. Their saved answers will be handed in, and they can’t write any more. You can’t undo this.`;
}
