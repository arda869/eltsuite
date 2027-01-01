import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebase';
import type { AnswerKey, Responses } from './questions';

export function assessTask(classId: string, itemId: string, taskId: string, action: 'check' | 'reset' = 'check', all = false) {
  const call = httpsCallable<{ classId: string; itemId: string; taskId: string; action: 'check' | 'reset'; all: boolean }, { key: AnswerKey | null; checked: boolean; responses?: Responses; /** A PDF given to a class: which answers are right, and never the answers. */ right?: Record<string, boolean | boolean[]> }>(getFunctions(app, 'us-central1'), 'assessTask');
  return call({ classId, itemId, taskId, action, all }).then(result => result.data);
}
/** The lesson is over: what this learner answered in it goes to the teacher (functions/learning/taken-in.js). */
export const sendAtEnd = (classId: string, itemId: string) =>
  httpsCallable<Record<string, unknown>, { taken: number }>(getFunctions(app, 'us-central1'), 'assessTask')({ classId, itemId, action: 'end' }).then((r) => r.data.taken);
export function resubmitCorrection(classId: string, taskId: string, questionId: string) {
  return httpsCallable<{ classId: string; taskId: string; questionId: string }, { saved: boolean }>(getFunctions(app, 'us-central1'), 'resubmitCorrection')({ classId, taskId, questionId });
}
/** Checks a group's shared copy of a task (src/lib/copyStore.ts), reads its key again, or opens it for the wrong answers. */
export function assessCopy(classId: string, itemId: string, taskId: string, action: 'check' | 'read' | 'reset') {
  return httpsCallable<Record<string, unknown>, { key: AnswerKey | null; checked: boolean }>(getFunctions(app, 'us-central1'), 'assessTask')({ classId, itemId, taskId, action, shared: true }).then(r => r.data);
}
/** For the class's teachers: what learners wrote together becomes each one's own (functions/learning/shared-copy.js).
 *  Without a lesson: the lessons that ended before the server did this at the end of every lesson. */
export const keepShared = (classId: string, itemId?: string, taskIds?: string[]) =>
  httpsCallable<Record<string, unknown>, { kept: number }>(getFunctions(app, 'us-central1'), 'assessTask')({ classId, ...(itemId ? { itemId } : {}), ...(taskIds ? { taskIds } : {}), action: 'keep', shared: true }).then(r => r.data.kept);
