import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebase';
import type { AnswerKey, Responses } from './questions';

export function assessTask(classId: string, itemId: string, taskId: string, action: 'check' | 'reset' = 'check', all = false) {
  const call = httpsCallable<{ classId: string; itemId: string; taskId: string; action: 'check' | 'reset'; all: boolean }, { key: AnswerKey | null; checked: boolean; responses?: Responses }>(getFunctions(app, 'us-central1'), 'assessTask');
  return call({ classId, itemId, taskId, action, all }).then(result => result.data);
}
export function resubmitCorrection(classId: string, taskId: string, questionId: string) {
  return httpsCallable<{ classId: string; taskId: string; questionId: string }, { saved: boolean }>(getFunctions(app, 'us-central1'), 'resubmitCorrection')({ classId, taskId, questionId });
}
/** Checks a group's shared copy of a task (src/lib/copyStore.ts), reads its key again, or opens it for the wrong answers. */
export function assessCopy(classId: string, itemId: string, taskId: string, action: 'check' | 'read' | 'reset') {
  return httpsCallable<Record<string, unknown>, { key: AnswerKey | null; checked: boolean }>(getFunctions(app, 'us-central1'), 'assessTask')({ classId, itemId, taskId, action, shared: true }).then(r => r.data);
}
