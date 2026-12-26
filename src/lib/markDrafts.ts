// A mark and a comment a teacher is still writing. They are kept where marks on an exam wait before its results
// (examMarks), which only the class's teachers can read, so nothing of them reaches the learner before Done. One record
// for each teacher and learner's task; its scope is no exam's, so releasing results never sends one.
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { MarkGiven } from './markKeeping';

/** `was` and `version`: what the teacher saw, as in MarkGiven. */
export type MarkDraft = Pick<MarkGiven, 'mark' | 'was'> & { version: number };
type Work = { classId: string; taskId: string; learnerUid: string };

const at = (w: Work) => { const scope = `t_${w.taskId}~${auth.currentUser?.uid ?? ''}`; return { scope, ref: doc(db, 'classes', w.classId, 'examMarks', `${scope}_${w.learnerUid}`) }; };
export const readDrafts = async (w: Work) => ((await getDoc(at(w).ref)).data()?.given ?? {}) as Record<string, MarkDraft>;
/** All of this teacher's drafts for one learner's task, in place of the ones before. */
export const keepDrafts = (w: Work & { learnerId: string; itemId: string }, drafts: Record<string, MarkDraft>) => {
  const { scope, ref } = at(w);
  return setDoc(ref, { scope, learnerUid: w.learnerUid, learnerId: w.learnerId, itemId: w.itemId, given: JSON.parse(JSON.stringify(drafts)) }, { mergeFields: ['scope', 'learnerUid', 'learnerId', 'itemId', 'given'] });
};
