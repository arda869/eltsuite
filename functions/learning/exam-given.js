// What a teacher gives by hand on an exam: marks, comments, corrections asked for, and notes on the learner's words.
// Until the results are released it is kept where only the class's teachers can read it: `given` on the learner's
// examMarks record, and notes with `heldFor` in place of `learnerUid`. Releasing puts it on the learner's answers,
// and taking the results back brings it here again. Every move is one write: it is never gone from one place before
// it is in the other. Self-practice and lessons are not touched. src/lib/examResults.ts keeps the same rules.
import { FieldValue } from 'firebase-admin/firestore';

// True while the teacher has long answers to read or corrections to look at. The Classes
// list asks for these answers only (src/lib/needs.ts keeps the same rule).
export const waitingFor = (toMark, marks, corrections) =>
  (toMark ?? []).some(id => marks?.[id]?.score == null && !marks?.[id]?.given)
  || Object.values(corrections ?? {}).some(c => c?.status === 'resubmitted');

const some = o => Object.keys(o ?? {}).length > 0;
const hasGiven = g => some(g?.marks) || some(g?.corrections);

/** One mark in two places. What is on the answer came later (from a page opened before this was kept apart); what it
 *  leaves empty is taken from the other. */
export function joinMark(kept, later) {
  if (!kept || !later) return later ?? kept;
  const points = later.score == null ? kept : later, max = points.max ?? kept.max ?? later.max;
  const by = later.by ?? kept.by;
  return { ...(by ? { by } : {}), score: points.score ?? null, ...(max == null ? {} : { max }), comment: later.comment?.trim() ? later.comment : kept.comment ?? '', ...(points.crit ? { crit: points.crit } : {}), ...(later.given || kept.given ? { given: true } : {}), ...(later.say || kept.say ? { say: later.say ?? kept.say } : {}), ...(later.fields || kept.fields ? { fields: { ...kept.fields, ...later.fields } } : {}) };
}
export function joinGiven(kept, later) {
  const marks = { ...(kept?.marks ?? {}) };
  for (const [id, m] of Object.entries(later?.marks ?? {})) marks[id] = joinMark(marks[id], m);
  return { marks, corrections: { ...(kept?.corrections ?? {}), ...(later?.corrections ?? {}) } };
}

/** Whether one learner may see their results: the exam's are released, and theirs isn't open again or waiting to be
 *  released once more (reopenExam in assessment.js). */
export const sharedWith = (released, run) => !!released && !(run && (run.held || !run.submittedMs));
const runRef = (root, scope, uid) => root.collection('examRuns').doc(`${scope}_${uid}`);

const markRef = (root, scope, uid) => root.collection('examMarks').doc(`${scope}_${uid}`);
/** What is kept for one task, read in the write that puts it on the learner's answer. */
export async function keptGiven(tx, root, scope, taskId, uid) {
  const ref = markRef(root, scope, uid), kept = (await tx.get(ref)).get('given')?.[taskId];
  return hasGiven(kept) ? { given: kept, clear: () => tx.update(ref, { [`given.${taskId}`]: FieldValue.delete() }) } : null;
}

/** An exam's answer as it should be now: its marks beside the exam until the results are released, and on the answer
 *  once they are (or once it is no exam any more). True when something was moved. */
export async function placeGiven(db, root, answerRef) {
  return db.runTransaction(async tx => {
    const answer = await tx.get(answerRef);
    if (!answer.exists) return false;
    const { itemId, taskId, learnerUid: uid, learnerId } = answer.data();
    if (!itemId || !taskId || !uid || taskId === '__exam__') return false;
    const itemRef = root.collection('items').doc(itemId);
    const [item, task] = await Promise.all([tx.get(itemRef), tx.get(itemRef.collection('tasks').doc(taskId))]);
    if (!item.exists || !task.exists) return false;
    const whole = item.get('type') === 'exam', exam = whole || !!task.get('exam');
    const scope = whole ? `i_${itemId}` : `t_${taskId}`;
    const mine = { marks: answer.get('marks'), corrections: answer.get('corrections') };
    const run = exam ? (await tx.get(runRef(root, scope, uid))).data() : null;
    if (!exam || sharedWith((whole ? item : task).get('examReleased'), run)) {
      const kept = await keptGiven(tx, root, scope, taskId, uid);
      if (!kept) return false;
      const { marks, corrections } = joinGiven(kept.given, mine);
      tx.update(answerRef, { marks, ...(some(corrections) ? { corrections } : {}), ...(answer.get('checked') ? { waiting: waitingFor(answer.get('toMark'), marks, corrections) } : {}) });
      kept.clear();
      return true;
    }
    if (!hasGiven(mine)) return false;
    const ref = markRef(root, scope, uid), record = await tx.get(ref), old = record.get('given')?.[taskId];
    const next = joinGiven(old, mine);
    if (record.exists) tx.update(ref, { [`given.${taskId}`]: next });
    else tx.set(ref, { scope, learnerUid: uid, learnerId: learnerId ?? '', itemId, given: { [taskId]: next } });
    tx.update(answerRef, { marks: FieldValue.delete(), corrections: FieldValue.delete() });
    return true;
  });
}

/** A note on a learner's words in an exam, in the same way. */
export async function placeNote(db, root, noteRef) {
  return db.runTransaction(async tx => {
    const note = await tx.get(noteRef);
    const uid = note.get('heldFor') ?? note.get('learnerUid'), taskId = note.get('taskId');
    if (!note.exists || note.get('target') !== 'answer' || !uid || !taskId) return false;
    const itemId = (await tx.get(root.collection('answers').doc(`${taskId}_${uid}`))).get('itemId');
    if (!itemId) return false;
    const itemRef = root.collection('items').doc(itemId);
    const [item, task] = await Promise.all([tx.get(itemRef), tx.get(itemRef.collection('tasks').doc(taskId))]);
    const whole = item.get('type') === 'exam', exam = whole || !!task.get('exam');
    const run = exam ? (await tx.get(runRef(root, whole ? `i_${itemId}` : `t_${taskId}`, uid))).data() : null;
    const held = exam && !sharedWith((whole ? item : task).get('examReleased'), run);
    if (held === !!note.get('heldFor')) return false;
    tx.update(noteRef, held ? { heldFor: uid, visibility: 'held', learnerUid: FieldValue.delete() } : { learnerUid: uid, visibility: 'private', heldFor: FieldValue.delete() });
    return true;
  });
}
export async function placeNotes(db, root, taskIds) {
  for (const taskId of taskIds) {
    const notes = (await root.collection('annotations').where('taskId', '==', taskId).get()).docs.filter(n => n.get('target') === 'answer');
    for (let n = 0; n < notes.length; n += 10) await Promise.all(notes.slice(n, n + 10).map(x => placeNote(db, root, x.ref)));
  }
}
