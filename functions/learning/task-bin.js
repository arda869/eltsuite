// A task deleted from a lesson waits in Recently deleted for 30 days, as a lesson does (lesson-bin.js). The page that deletes
// it puts it there in the same write (src/lib/taskBin.ts):
//   classes/{c}/deletedTasks/{id}   or   sharedDocs/{file}/deletedTasks/{id}   which lesson, what it was called, its task ids, when
//   …/kept/{n}                       the task, its versions' tasks, their answers and notes, each with its place
// What learners did with it stays where it is, by the task's id, so it is there again when the task is. This clears both.
import { WITH_ITEM } from './lesson-deleted.js';

const KEEP_MS = 30 * 864e5;
const validId = v => typeof v === 'string' && v.length > 0 && v.length < 200 && !v.includes('/');

/** For good: the task, and what learners did with it. A task that is in its lesson again keeps everything. */
export async function eraseDeletedTask(db, ref) {
  const bin = await ref.get(), root = ref.parent.parent, itemId = bin.get('itemId'), inClass = root.parent.id === 'classes';
  if (!bin.exists) return;
  const lesson = inClass ? validId(itemId) ? root.collection('items').doc(itemId) : null : root;
  for (const id of lesson ? (bin.get('taskIds') ?? []).filter(validId) : []) {
    const task = lesson.collection('tasks').doc(id);
    if ((await task.get()).exists) continue;
    if (inClass) {
      const mine = d => d.get('taskId') === id || d.id.startsWith(`${id}_`);
      for (const name of WITH_ITEM) if (name !== 'deletedTasks') for (const d of (await root.collection(name).where('itemId', '==', itemId).get()).docs) if (mine(d)) await db.recursiveDelete(d.ref);
      for (const d of (await root.collection('files').where('itemId', '==', itemId).where('use', '==', 'say').get()).docs) if (mine(d)) await db.recursiveDelete(d.ref);
      for (const d of (await root.collection('annotations').where('taskId', '==', id).get()).docs) await db.recursiveDelete(d.ref);
      for (const name of ['examRuns', 'examMarks']) for (const d of (await root.collection(name).where('scope', '==', `t_${id}`).get()).docs) await db.recursiveDelete(d.ref);
    }
    await db.recursiveDelete(task); // its earlier versions
  }
  await db.recursiveDelete(ref);
}

/** The scheduled job: every task whose 30 days are up. */
export async function purgeDeletedTasks(db, now = Date.now(), failures = []) {
  let removed = 0;
  for (const d of (await db.collectionGroup('deletedTasks').where('deletedAt', '<=', now - KEEP_MS).select('deletedAt').get()).docs) {
    try {
      const mine = await db.runTransaction(async tx => {
        const s = await tx.get(d.ref);
        if (!s.exists || !(s.get('deletedAt') <= now - KEEP_MS)) return false;
        tx.update(d.ref, { purgingAt: now }); return true;
      });
      if (!mine) continue;
      await eraseDeletedTask(db, d.ref);
      removed++;
    } catch (e) { console.error(`Deleted task cleanup failed for ${d.ref.path}: ${e.message}`); failures.push(e); }
  }
  return removed;
}
