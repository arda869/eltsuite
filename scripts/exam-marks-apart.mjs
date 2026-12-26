// Marks, comments and notes a teacher gave on an exam before they were kept apart from the learner's answers go beside
// the exam until its results are released, with the code the server uses (functions/learning/exam-given.js). Each one
// is moved in one write, so it is never missing. Exams whose results are out, lessons and self-practice are left as
// they are. Running it again does nothing: pages opened before the release are looked after as they save.
//
//   node scripts/exam-marks-apart.mjs           says how many answers it would move and writes nothing
//   node scripts/exam-marks-apart.mjs --write   moves them: only in the deploy workflow, or against the emulators
import { pathToFileURL } from 'node:url';
import { placeGiven, placeNotes } from '../functions/learning/exam-given.js';

const some = (o) => Object.keys(o ?? {}).length > 0;

export async function moveExamMarks(db, { write = false } = {}) {
  const r = { exams: 0, answers: 0, notes: 0 }, exams = new Map();
  for (const run of (await db.collectionGroup('examRuns').get()).docs) {
    const root = run.ref.parent.parent, { scope, uid } = run.data();
    if (!scope || !uid) continue;
    const k = `${root.path}|${scope}`;
    if (!exams.has(k)) exams.set(k, { root, scope, uids: [] });
    exams.get(k).uids.push(uid);
  }
  for (const { root, scope, uids } of exams.values()) {
    const id = scope.slice(2), whole = scope.startsWith('i_');
    let item = whole ? await root.collection('items').doc(id).get() : null;
    if (whole && (!item.exists || item.get('type') !== 'exam' || item.get('examReleased'))) continue;
    const taskIds = whole ? (await item.ref.collection('tasks').select().get()).docs.map((t) => t.id) : [id];
    const answers = (await Promise.all(uids.flatMap((uid) => taskIds.map((t) => root.collection('answers').doc(`${t}_${uid}`).get())))).filter((a) => a.exists);
    if (!whole) {
      const itemId = answers[0]?.get('itemId'), task = itemId ? await root.collection('items').doc(itemId).collection('tasks').doc(id).get() : null;
      if (!task?.get('exam') || task.get('examReleased')) continue;
    }
    r.exams++;
    for (const a of answers) if (some(a.get('marks')) || some(a.get('corrections'))) { r.answers++; if (write) await placeGiven(db, root, a.ref); }
    for (const t of taskIds) r.notes += (await root.collection('annotations').where('taskId', '==', t).get()).docs.filter((n) => n.get('target') === 'answer' && n.get('learnerUid')).length;
    if (write) await placeNotes(db, root, taskIds);
  }
  return r;
}
export const says = (r, write) => `${r.exams} exams whose results aren’t released. ${write ? 'Moved' : 'To move'}: marks on ${r.answers} answers, ${r.notes} notes.`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const write = process.argv.includes('--write'), inDeploy = process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_WORKFLOW === 'Deploy to Firebase' && process.env.GITHUB_REF === 'refs/heads/main';
  if (write && !inDeploy) throw Error('This writes only from the deploy workflow.');
  const { initializeApp } = await import('../functions/node_modules/firebase-admin/lib/esm/app/index.js');
  const { getFirestore } = await import('../functions/node_modules/firebase-admin/lib/esm/firestore/index.js');
  initializeApp({ projectId: 'lesson-lit' });
  console.log(says(await moveExamMarks(getFirestore(), { write }), write));
}
