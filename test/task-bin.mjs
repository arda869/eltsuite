// Recently deleted for a task, against a disposable Firestore: who may put one there, read it and take it out (as the page
// does, src/lib/taskBin.ts), many at once, what goes with its lesson, and what is cleared after 30 days and not before.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { deletedLessonFor, keepDeletedLesson } from '../functions/learning/lesson-bin.js';
import { purgeDeletedTasks } from '../functions/learning/task-bin.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const projectId = 'demo-task-bin', app = initializeApp({ projectId }, 'task-bin'), db = getFirestore(app);
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const put = (path, data = {}) => db.doc(path).set(data), there = async (path) => (await db.doc(path).get()).exists, DAY = 864e5, now = Date.now();
const as = (uid, role = 'teacher') => env.authenticatedContext(uid, { email: `${uid}@example.com`, role }).firestore();
/** One write, as the page does it: into the bin, and out of the lesson. */
const bin = (who, ids, { base = 'classes/c', tasks = 'classes/c/items/one/tasks', itemId = 'one', deletedAt = now } = {}) => {
  const b = writeBatch(who);
  for (const id of ids) {
    b.set(doc(who, `${base}/deletedTasks/b-${id}`), { itemId, title: id, taskIds: [id], deletedAt, main: null });
    for (const part of ['', 'key', 'notes']) { b.set(doc(who, `${base}/deletedTasks/b-${id}/kept/${id}_${part || 'task'}`), { itemId, task: id, part, data: { n: part } }); b.delete(doc(who, `${tasks}/${id}${part && `/private/${part}`}`)); }
  }
  return b.commit();
};
const out = (who, id, base = 'classes/c') => { const b = writeBatch(who); for (const part of ['task', 'key', 'notes']) b.delete(doc(who, `${base}/deletedTasks/b-${id}/kept/${id}_${part}`)); b.delete(doc(who, `${base}/deletedTasks/b-${id}`)); return b.commit(); };
const task = async (id) => {
  await put(`classes/c/items/one/tasks/${id}`, { title: id, hidden: false, locked: false }); await put(`classes/c/items/one/tasks/${id}/private/key`, { q: 1 }); await put(`classes/c/items/one/tasks/${id}/versions/v1`, { q: 1 });
  await put(`classes/c/answers/${id}_mia`, { itemId: 'one', taskId: id, learnerUid: 'mia' }); await put(`classes/c/plays/${id}_m_mia`, { itemId: 'one', uid: 'mia' }); await put(`classes/c/annotations/${id}a`, { taskId: id }); await put(`classes/c/examRuns/t_${id}_mia`, { scope: `t_${id}`, uid: 'mia' });
};
const WORK = (id) => [`answers/${id}_mia`, `plays/${id}_m_mia`, `annotations/${id}a`, `examRuns/t_${id}_mia`, `items/one/tasks/${id}/versions/v1`].map((p) => 'classes/c/' + p);
try {
  await put('classes/c', { teacherId: 'ann', status: 'active', coTeachers: { cem: { role: 'co' }, vic: { role: 'viewer' } } });
  for (const u of ['ann', 'cem', 'vic', 'dee', 'eve']) await put(`users/${u}`, { role: 'teacher' });
  await put('users/mia', { role: 'learner', classId: 'c' }); await put('accounts/mia', { suspended: false }); await put('classes/c/members/mia', { learnerId: 'l-mia' });
  await put('classes/c/items/one', { title: 'One', type: 'lesson', hidden: false, locked: false, editors: { eve: true } }); await put('classes/c/items/two', { title: 'Two' });

  // Who may: the class's teachers, and a colleague the lesson is shared with, in that lesson alone.
  await task('a'); for (const u of ['vic', 'dee', 'mia']) await assertFails(bin(as(u), ['a']));
  await assertSucceeds(bin(as('ann'), ['a'])); assert.equal(await there('classes/c/items/one/tasks/a'), false);
  for (const u of ['ann', 'cem']) { assert.equal((await getDocs(collection(as(u), 'classes/c/deletedTasks'))).size, 1); assert.equal((await getDocs(collection(as(u), 'classes/c/deletedTasks/b-a/kept'))).size, 3); }
  for (const u of ['vic', 'dee', 'mia']) { await assertFails(getDocs(collection(as(u), 'classes/c/deletedTasks'))); await assertFails(getDocs(collection(as(u), 'classes/c/deletedTasks/b-a/kept'))); await assertFails(out(as(u), 'a')); }
  for (const p of WORK('a')) assert.ok(await there(p), p + ' went with the task');
  await assertSucceeds(out(as('cem'), 'a')); await task('b'); await assertSucceeds(bin(as('eve'), ['b'])); await assertSucceeds(out(as('eve'), 'b')); await assertFails(bin(as('eve'), ['b'], { itemId: 'two' }));
  // Thirty at once: one write may look at twenty documents only.
  const many = Array.from({ length: 30 }, (_, n) => 'm' + n); await Promise.all(many.map(task)); await assertSucceeds(bin(as('ann'), many)); await assertSucceeds(Promise.all(many.slice(1).map((id) => out(as('ann'), id))));

  // With its lesson: away, back, and there to restore again.
  const was = (await db.doc('classes/c/items/one').get()).data(); await db.doc('classes/c/items/one').delete(); await keepDeletedLesson(db, 'c', 'one', was);
  assert.equal(await there('classes/c/deletedTasks/b-m0'), false); await deletedLessonFor(db, { uid: 'ann', token: {} }, { classId: 'c', itemId: 'one', action: 'restore' });
  assert.ok(await there('classes/c/deletedTasks/b-m0/kept/m0_key')); assert.ok(await there('classes/c/answers/m0_mia'));

  // 30 days, not a minute sooner. One that is in its lesson again keeps its work.
  await task('old'); await task('back'); await bin(as('ann'), ['old', 'back'], { deletedAt: now - 30 * DAY + 60_000 }); await put('classes/c/items/one/tasks/back', { title: 'back' });
  assert.equal(await purgeDeletedTasks(db, now), 0); assert.ok(await there('classes/c/deletedTasks/b-old/kept/old_key')); assert.equal(await purgeDeletedTasks(db, now + 120_000), 2);
  for (const p of WORK('old')) assert.equal(await there(p), false, p + ' stays'); for (const p of [...WORK('back'), ...WORK('m0')]) assert.ok(await there(p), p + ' went');
  assert.equal(await there('classes/c/deletedTasks/b-old/kept/old_key'), false);
  // For good, now: the class's own teachers.
  const erase = (uid) => deletedLessonFor(db, { uid, token: {} }, { classId: 'c', itemId: 'b-m0', action: 'eraseTask' });
  for (const u of ['vic', 'eve', 'mia']) await assert.rejects(erase(u), /Only the class’s teachers/); await erase('cem'); for (const p of WORK('m0')) assert.equal(await there(p), false, p);

  // A lesson of My Files: who can edit it, and never somebody who only reads it.
  await put('sharedDocs/f', { owner: 'ann', kind: 'lesson', memberIds: ['cem', 'vic', 'mia'], members: { cem: { role: 'edit' }, vic: { role: 'view' }, mia: { role: 'edit', kind: 'learner' } } });
  for (const u of ['vic', 'dee', 'mia']) { const o = as(u), b = writeBatch(o); b.set(doc(o, 'sharedDocs/f/deletedTasks/x'), { itemId: 'f' }); await assertFails(b.commit()); await assertFails(getDocs(collection(as(u), 'sharedDocs/f/deletedTasks'))); }
  const d = as('cem'), w = writeBatch(d); w.set(doc(d, 'sharedDocs/f/deletedTasks/b-q'), { itemId: 'f', taskIds: ['q'], deletedAt: now - 31 * DAY }); w.set(doc(d, 'sharedDocs/f/deletedTasks/b-q/kept/q_notes'), { itemId: 'f', task: 'q', part: 'notes', data: {} }); await assertSucceeds(w.commit());
  assert.equal((await getDocs(collection(as('ann'), 'sharedDocs/f/deletedTasks/b-q/kept'))).size, 1); assert.equal(await purgeDeletedTasks(db, now), 1); assert.equal(await there('sharedDocs/f/deletedTasks/b-q/kept/q_notes'), false); assert.ok(await there('sharedDocs/f'));
  console.log('PASS a deleted task waits 30 days with its answers, comes back with them, and only its teachers reach it.');
} finally { await env.cleanup(); await deleteApp(app); }
