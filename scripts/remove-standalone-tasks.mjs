// Removes standalone tasks (the tasks kept on their own in My Files, users/{uid}/libTasks), now
// that every task lives in a lesson. They are deleted, not moved into a lesson.
//
//   node scripts/remove-standalone-tasks.mjs            what it would delete (changes nothing)
//   node scripts/remove-standalone-tasks.mjs --confirm  deletes it. This can't be undone.
//
// It deletes every users/{uid}/libTasks/{id} record, with anything under it. A lesson task that was
// linked to one keeps its own content: only its link (lib) is cleared, so nothing in a lesson is lost.
// Run it with the deploy key (GOOGLE_APPLICATION_CREDENTIALS), like the other scripts. The space
// each teacher uses is recounted by scripts/space.mjs on its next run.
import { createRequire } from 'node:module';
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, applicationDefault, deleteApp } = deps('firebase-admin/app');
const { getFirestore, FieldValue } = deps('firebase-admin/firestore');

const CONFIRM = process.argv.includes('--confirm');
const app = initializeApp({ credential: applicationDefault(), projectId: 'lesson-lit' });
const db = getFirestore();
const tally = { tasks: 0, teachers: 0, linksCleared: 0 };

try {
  const all = await db.collectionGroup('libTasks').get();
  const owners = new Set();
  for (const d of all.docs) {
    const uid = d.ref.parent.parent?.id ?? '?';
    owners.add(uid);
    tally.tasks++;
    console.log(`task  ${uid}/${d.id}  “${d.get('title') ?? ''}”  used in ${(d.get('uses') ?? []).length} lesson(s)`);
    for (const use of d.get('uses') ?? []) {
      const [classId, itemId, taskId] = String(use).split('/');
      if (!classId || !itemId || !taskId) continue;
      const ref = db.doc(`classes/${classId}/items/${itemId}/tasks/${taskId}`);
      const t = await ref.get();
      if (!t.exists || t.get('lib.id') !== d.id) continue;
      tally.linksCleared++;
      if (CONFIRM) await ref.update({ lib: FieldValue.delete() });
    }
    if (CONFIRM) await db.recursiveDelete(d.ref);
  }
  tally.teachers = owners.size;
  console.log(`${CONFIRM ? 'Deleted' : 'Would delete'} ${tally.tasks} standalone task(s) from ${tally.teachers} teacher(s); ${tally.linksCleared} lesson task link(s) ${CONFIRM ? 'cleared' : 'to clear'}.`);
  if (!CONFIRM) console.log('Nothing was changed. Run again with --confirm to delete.');
} finally {
  await deleteApp(app);
}
