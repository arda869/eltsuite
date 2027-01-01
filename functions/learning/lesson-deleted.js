import { FieldValue } from 'firebase-admin/firestore';

// What goes with a lesson: its tasks, their answer keys and what learners and teachers did with it. lesson-bin.js keeps all
// of it for 30 days, and this erases it. It works only on the lesson it is given: it never looks for what lessons deleted
// before left behind. Kept on purpose: attendance (the learner was there; what the teacher wrote beside it goes, in registers), recaps, the notebook's section, the class
// discussion and the files learners sent, which their portfolio shows. Pronunciation recordings are the exception: they are learners' voices, and go with the lesson.

/** What is kept beside the lesson and says which lesson it is about. */
export const WITH_ITEM = ['deletedTasks', 'answers', 'mistakes', 'surveyResponses', 'activities', 'feedbackChecks', 'sayChecks', 'examMarks', 'extraTime', 'penMarks', 'penGiven', 'privateNotes', 'plays', 'caught', 'replays', 'registers'];

async function clear(db, query) {
  for (;;) {
    const rows = await query.limit(200).get();
    for (const row of rows.docs) await db.recursiveDelete(row.ref);
    if (rows.size < 200) return;
  }
}

const validKey = v => typeof v === 'string' && v.length > 0 && !v.includes('/');
const holds = (n, key) => !!n && ((n.type === 'collab' && n.attrs?.docKey === key) || (n.content ?? []).some(c => holds(c, key)));
const RANK = ['view', 'comment', 'suggest', 'edit'];
/** A document that stood on its own in the class (src/beside/give.ts) is taken away from its learners, unless something else in
 *  the class has it too. They get back what they could do with it before, and never more than they could with it here.
 *  keep: told what is about to go. */
export async function takeDocBack(db, classId, itemId, docKey, keep) {
  if (typeof docKey !== 'string' || !docKey || docKey.includes('/')) return false;
  const root = db.doc(`classes/${classId}`), kept = await root.collection('collabs').doc(docKey).get();
  if (!kept.exists) return false;
  for (const item of (await root.collection('items').get()).docs) {
    if (item.id === itemId) continue;
    if (item.get('docKey') === docKey || (await item.ref.collection('tasks').get()).docs.some(t => holds(t.get('content'), docKey))) return false;
  }
  const id = kept.get('fileDoc'), file = typeof id === 'string' && id && !id.includes('/') ? await db.doc(`sharedDocs/${id}`).get() : null, now = file?.get('docKey') === docKey ? file.get(`classes.${classId}`) : null;
  await keep?.(kept, file, now);
  await kept.ref.delete();
  if (!now) return true;
  const before = kept.get('before'), back = RANK.includes(before) && RANK.indexOf(before) <= RANK.indexOf(now.role) ? { ...now, role: before } : FieldValue.delete();
  await file.ref.update({ [`classes.${classId}`]: back });
  return true;
}

/** What is kept beside the lesson and is about it: run gets one search after another. */
export async function eachPart(db, classId, itemId, was, run) {
  const root = db.doc(`classes/${classId}`), tasks = await root.collection('items').doc(itemId).collection('tasks').select().get();
  if (validKey(was?.ask?.id)) {
    const totals = root.collection('surveyResults').doc(was.ask.id);
    await run({ limit: () => ({ get: async () => { const d = await totals.get(); return { size: 1, docs: d.exists ? [d] : [] }; } }) });
    await run(root.collection('surveyDone').where('surveyId', '==', was.ask.id));
  }
  for (const name of WITH_ITEM) await run(root.collection(name).where('itemId', '==', itemId));
  // Learners' voices don't outlast the lesson they recorded them for.
  await run(root.collection('files').where('itemId', '==', itemId).where('use', '==', 'say'));
  await run(root.collection('deckProgress').where('deckKey', '==', `i_${itemId}`));
  for (const scope of [`i_${itemId}`, ...tasks.docs.map(t => `t_${t.id}`)])
    for (const name of ['examRuns', 'examMarks']) await run(root.collection(name).where('scope', '==', scope));
}

export async function clearDeletedLesson(db, classId, itemId, was = {}) {
  const root = db.doc(`classes/${classId}`), item = root.collection('items').doc(itemId);
  const [cls, now] = await Promise.all([root.get(), item.get()]);
  if (!cls.exists || now.exists) return false; // the class goes by itself (learners/class.js); a lesson that is there is never cleared
  if (was?.tool === 'doc') await takeDocBack(db, classId, itemId, was.docKey);
  if (was?.tool === 'file' || was?.tool === 'folder') await root.collection('givenFiles').doc(itemId).delete();
  await eachPart(db, classId, itemId, was, query => clear(db, query));
  // The tasks go last: tried again after a failure, it still finds them.
  for (const part of await item.listCollections()) await db.recursiveDelete(part);
  return true;
}
