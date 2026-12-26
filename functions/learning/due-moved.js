import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { firstHandIn, isLate } from './late.js';

// A due date moved later, or taken away: work that was late and meets the new date stops being late, for good, also
// if the date is moved back after that. Moved earlier, work that met the old date keeps being on time. Screens work it out for themselves meanwhile (stillLate). Only `late` is
// written: when the work was handed in, its score, marks and comments stay as they are.

/** `movedAt`: work handed in after the date was moved was measured by the new date already. */
export async function clearLate(db, classId, itemId, before, after, movedAt) {
  if ((before || null) === (after || null)) return 0;
  const root = db.doc(`classes/${classId}`), item = root.collection('items').doc(itemId);
  const tasks = await item.collection('tasks').select().get();
  const scopes = [`i_${itemId}`, ...tasks.docs.map(t => `t_${t.id}`)];
  const [answers, ...runs] = await Promise.all([
    root.collection('answers').where('itemId', '==', itemId).where('late', '==', true).get(),
    ...scopes.map(scope => root.collection('examRuns').where('scope', '==', scope).where('late', '==', true).get()),
  ]);
  const meets = at => !!at && at <= movedAt && (!isLate(at, before) || !isLate(at, after));
  const todo = [...answers.docs.map(d => [d.ref, a => a.firstIn || a.submittedAt]), ...runs.flatMap(r => r.docs.map(d => [d.ref, firstHandIn]))];
  let cleared = 0;
  for (let n = 0; n < todo.length; n += 20) await Promise.all(todo.slice(n, n + 20).map(([ref, at]) => db.runTransaction(async tx => {
    // Read again: it may have been checked again since.
    const now = await tx.get(ref);
    if (!now.exists || now.get('late') !== true || !meets(at(now.data()))) return false;
    tx.update(ref, { late: false });
    return true;
  }).then(done => { if (done) cleared++; })));
  return cleared;
}

export const dueDateMoved = onDocumentUpdated({ document: 'classes/{classId}/items/{itemId}', region: 'us-central1', maxInstances: 5, retry: true }, event =>
  clearLate(getFirestore(), event.params.classId, event.params.itemId, event.data?.before.get('due') ?? null, event.data?.after.get('due') ?? null, Date.parse(event.time)));
