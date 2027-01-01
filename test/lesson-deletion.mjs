// Deleting a lesson, against a disposable Firestore: its tasks, keys and learners' answers go, nothing else does, and
// what a lesson deleted before left behind is not touched.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { clearDeletedLesson } from '../functions/learning/lesson-deleted.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const app = initializeApp({ projectId: 'demo-lesson-deletion' }, 'lesson-deletion'), db = getFirestore(app);
try {
  const put = (path, data = {}) => db.doc(`classes/c/${path}`).set(data), there = async (path) => (await db.doc(`classes/c/${path}`).get()).exists;
  await db.doc('classes/c').set({ teacherId: 't' });
  const seed = async (id) => {
    await put(`items/${id}/tasks/${id}t`); await put(`items/${id}/tasks/${id}t/private/key`); await put(`items/${id}/private/plan`);
    for (let n = 0; n < (id === 'one' ? 230 : 2); n++) await put(`answers/${id}t_${n}`, { itemId: id });
    await put(`mistakes/${id}m`, { itemId: id }); await put(`plays/${id}t_m_x`, { itemId: id }); await put(`caught/${id}t_m_x`, { itemId: id }); await put(`replays/${id}t_m_0`, { itemId: id }); await put(`registers/${id}s_0`, { itemId: id, key: id, did: 'Unit 4' }); await put(`privateNotes/${id}n`, { itemId: id, uid: 't' }); await put(`privateNotes/${id}co`, { itemId: id, uid: 'a colleague' }); await put(`surveyResponses/${id}s`, { itemId: id }); await put(`activities/${id}a`, { itemId: id }); await put(`activities/${id}a/views/x`);
    await put(`deckProgress/i_${id}_x`, { deckKey: `i_${id}` }); await put(`examRuns/t_${id}t_x`, { scope: `t_${id}t` }); await put(`examMarks/i_${id}_x`, { scope: `i_${id}` }); await put(`examMarks/t_${id}t~t_x`, { scope: `t_${id}t~t`, itemId: id });
    await put(`sayChecks/${id}c`, { itemId: id }); await put(`files/${id}v`, { itemId: id, use: 'say' }); await put(`files/${id}v_p0`, { itemId: id, use: 'say' }); await put(`files/${id}f`, { itemId: id });
    await put(`attendance/${id}_x`, { itemId: id }); await put(`recaps/${id}_x`, { itemId: id });
  };
  const goes = (id) => [`items/${id}/tasks/${id}t`, `items/${id}/tasks/${id}t/private/key`, `items/${id}/private/plan`, `answers/${id}t_0`, `mistakes/${id}m`, `plays/${id}t_m_x`, `caught/${id}t_m_x`, `replays/${id}t_m_0`, `registers/${id}s_0`, `privateNotes/${id}n`, `privateNotes/${id}co`, `surveyResponses/${id}s`, `activities/${id}a`, `activities/${id}a/views/x`, `sayChecks/${id}c`, `files/${id}v`, `files/${id}v_p0`, `deckProgress/i_${id}_x`, `examRuns/t_${id}t_x`, `examMarks/i_${id}_x`, `examMarks/t_${id}t~t_x`];
  for (const id of ['one', 'kept', 'before']) await seed(id);
  await put('items/one', { title: 'One' }); await put('items/kept', { title: 'Kept' }); // “before” was deleted long ago
  assert.equal(await clearDeletedLesson(db, 'c', 'one'), false, 'never while the lesson is there');
  assert.ok(await there('answers/onet_0'));
  await db.doc('classes/c/items/one').delete();
  assert.equal(await clearDeletedLesson(db, 'c', 'one'), true);
  for (const p of goes('one')) assert.equal(await there(p), false, p);
  assert.equal((await db.collection('classes/c/answers').where('itemId', '==', 'one').get()).size, 0);
  for (const id of ['kept', 'before']) for (const p of goes(id)) assert.equal(await there(p), true, p);
  for (const p of ['attendance/one_x', 'recaps/one_x', 'files/onef', 'items/kept']) assert.equal(await there(p), true, p);
  assert.equal(await clearDeletedLesson(db, 'c', 'one'), true, 'again does no harm');
  console.log('PASS deleting a lesson takes its tasks, keys and answers, and nothing else.');
} finally { await deleteApp(app); }
