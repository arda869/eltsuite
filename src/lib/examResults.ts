// The plain rules for a handed-in exam's results. Only type imports here, so they can be tested in Node.
import type { AnswerDoc } from './tasks';
import type { ExamRun } from './exam';

/** `classes/{id}/examMarks/{scope}_{uid}`: written by the server, read by the class's teachers. */
export type ExamMarks = {
  scope: string; learnerUid: string; learnerId: string; itemId: string; submittedMs: number; released?: boolean;
  tasks: Record<string, Pick<AnswerDoc, 'score' | 'total' | 'toMark' | 'ungradedIds' | 'blank'>>;
};
const GRACE_MS = 60_000; // EXAM_GRACE_MS, which can't be imported here without the app

/** Answers with the scores of handed-in exams. A task left empty has no answer of its own, and gets one. */
export function withExamMarks(answers: AnswerDoc[], marks: ExamMarks[]): AnswerDoc[] {
  if (!marks.length) return answers;
  const id = (taskId: string, uid: string) => `${taskId}_${uid}`;
  const results = new Map(marks.flatMap((m) => Object.entries(m.tasks ?? {}).map(([taskId, r]) => [id(taskId, m.learnerUid), { m, taskId, r }] as const)));
  const out = answers.map((a) => {
    const hit = results.get(id(a.taskId, a.learnerUid));
    if (!hit) return a;
    results.delete(id(a.taskId, a.learnerUid));
    return a.checked ? a : { ...a, ...hit.r, checked: true, submittedAt: hit.m.submittedMs };
  });
  for (const { m, taskId, r } of results.values()) out.push({ learnerUid: m.learnerUid, learnerId: m.learnerId, itemId: m.itemId, taskId, responses: {}, ...r, checked: true, submittedAt: m.submittedMs });
  return out;
}

/** When an exam next needs the server: now, later (a learner's time runs out), or never (null). */
export function nextSettling(exam: { scope: string; minutes: number | null; released: boolean }, runs: ExamRun[], marks: ExamMarks[], now: number): number | null {
  const have = new Map(marks.filter((m) => m.scope === exam.scope).map((m) => [m.learnerUid, m]));
  let next: number | null = null;
  for (const run of runs) {
    if (run.scope !== exam.scope) continue;
    const m = have.get(run.uid);
    const at = run.submittedMs ? (!m || m.submittedMs !== run.submittedMs || (exam.released && !m.released) ? now : null)
      : exam.minutes ? run.startMs + exam.minutes * 60_000 + GRACE_MS + 1000 : null;
    if (at !== null) next = Math.min(next ?? Infinity, Math.max(at, now));
  }
  return next;
}

/** A time limit as the teacher typed it: nothing is no limit, and undefined is not a time. */
export function minutesFrom(typed: string): number | null | undefined {
  if (!typed.trim()) return null;
  const n = Number(typed.replace(/\D/g, ''));
  return n ? Math.min(600, n) : undefined;
}
