// A mark and a comment, and the notes and codes, a teacher is still writing. They are kept where marks on an exam wait before its results
// (examMarks), which only the class's teachers can read, so nothing of them reaches the learner before Done. One record
// for each teacher and learner's task; its scope is no exam's, so releasing results never sends one.
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { MarkGiven } from './markKeeping';
import { NO_NOTES, hasNotes, type NotesDraft } from './noteKeeping';

/** `was` and `version`: what the teacher saw, as in MarkGiven. */
export type MarkDraft = Pick<MarkGiven, 'mark' | 'was'> & { version: number };
type Work = { classId: string; taskId: string; learnerUid: string };

const at = (w: Work) => { const scope = `t_${w.taskId}~${auth.currentUser?.uid ?? ''}`; return { scope, ref: doc(db, 'classes', w.classId, 'examMarks', `${scope}_${w.learnerUid}`) }; };
/** Where the notes are, beside the marks of each question. No question's id has a space. */
const NOTES = 'the notes';
export async function readDrafts(w: Work): Promise<{ marks: Record<string, MarkDraft>; notes: NotesDraft }> {
  const { [NOTES]: notes, ...marks } = ((await getDoc(at(w).ref)).data()?.given ?? {}) as Record<string, MarkDraft> & { [NOTES]?: NotesDraft };
  return { marks, notes: { ...NO_NOTES, ...notes } };
}
/** All of this teacher's drafts for one learner's task, in place of the ones before. */
export const keepDrafts = (w: Work & { learnerId: string; itemId: string }, drafts: Record<string, MarkDraft>, notes: NotesDraft) => {
  const { scope, ref } = at(w);
  return setDoc(ref, { scope, learnerUid: w.learnerUid, learnerId: w.learnerId, itemId: w.itemId, given: JSON.parse(JSON.stringify({ ...drafts, ...(hasNotes(notes) ? { [NOTES]: notes } : {}) })) }, { mergeFields: ['scope', 'learnerUid', 'learnerId', 'itemId', 'given'] });
};
