// Against a disposable Firestore, with the server's own code: a test in self-practice (an item of type `exam` with
// exam.test). One try, no answers after handing in or after a learner's own time, nothing about marks or right answers
// for a learner before the release, and extra time only the server saves and only its learner and the teachers read.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore } = need('firebase-admin/firestore');
const { assessTaskForLearner, reopenExam, runExamForLearner, setExtraTime, settleExam } = await import('../functions/learning/assessment.js');
const { clearDeletedLesson } = await import('../functions/learning/lesson-deleted.js');
const { remarkTask } = await import('../functions/learning/remark.js');
const projectId = 'demo-test-choice', env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId }, 'test-choice'), db = getFirestore(app);
const teacher = { uid: 'owner', token: {} }, mia = { uid: 'mia-u', token: {} }, leo = { uid: 'leo-u', token: {} };
const refused = (run, code) => assert.rejects(run, (e) => e.code === code || e.code === 'functions/' + code);
const MIN = 60_000, C = 'classes/c1', scope = 'i_t1', call = { classId: 'c1', scope, itemId: 't1' };
try {
  const put = (path, data) => db.doc(path).set(data);
  await put('users/owner', { role: 'teacher', displayName: 'Arda' }); for (const t of ['viewer', 'co']) await put(`users/${t}`, { role: 'teacher', displayName: t });
  await put(C, { teacherId: 'owner', status: 'active', coTeachers: { viewer: { role: 'viewer' }, co: { role: 'co' } } }); await put(`${C}/live/state`, { teaching: false });
  for (const [uid, id, name] of [['mia-u', 'mia', 'Mia'], ['leo-u', 'leo', 'Leo']]) {
    await put(`users/${uid}`, { role: 'learner', classId: 'c1', learnerId: id });
    await put(`${C}/members/${uid}`, { learnerId: id, displayName: name }); await put(`${C}/learners/${id}`, { displayName: name, authUid: uid });
  }
  await put(`${C}/items/t1`, { type: 'exam', exam: { minutes: 45, test: true }, title: 'Unit 3 test', hidden: false, locked: false });
  const gap = (id) => ({ type: 'gap', attrs: { id } }), content = { type: 'doc', content: [{ type: 'paragraph', content: [gap('g1'), gap('g2')] }] };
  await put(`${C}/items/t1/tasks/a`, { hidden: false, locked: false, content });
  await put(`${C}/items/t1/tasks/a/private/key`, { g1: { kind: 'gap', answers: ['one'] }, g2: { kind: 'gap', answers: ['two'] } });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@learners.lesson-lit.firebaseapp.com` }).firestore();
  const looks = env.authenticatedContext('viewer', { email: 'viewer@x.test', email_verified: true }).firestore(), helps = env.authenticatedContext('co', { email: 'co@x.test', email_verified: true }).firestore();
  const m = as('mia-u'), l = as('leo-u'), at = (who, path) => doc(who, `${C}/${path}`);
  let n = 0;
  const answer = (uid, id) => setDoc(doc(as(uid), `${C}/answers/a_${uid}`), { learnerUid: uid, learnerId: id, itemId: 't1', taskId: 'a', responses: { g1: 'one', g2: 'x' + ++n } }, { merge: true });
  const mine = () => answer('mia-u', 'mia'), his = () => answer('leo-u', 'leo');
  const run = async (uid) => (await db.doc(`${C}/examRuns/${scope}_${uid}`).get()).data();
  const begun = (uid, ago) => db.doc(`${C}/examRuns/${scope}_${uid}`).update({ startMs: Date.now() - ago });

  // Nothing before Start.
  await assertFails(mine());
  await assertFails(getDoc(at(m, 'items/t1/tasks/a/private/key')));

  // Extra time: the class's teachers, through the server. Learners read their own and nobody else's, not even whether there is any.
  await refused(setExtraTime(db, mia, { ...call, learnerId: 'mia', extra: { percent: 50 } }), 'permission-denied');
  for (const extra of [{ percent: 0 }, { percent: 1.5 }, { minutes: 6000 }, {}, { hours: 2 }]) await refused(setExtraTime(db, teacher, { ...call, learnerId: 'mia', extra }), 'invalid-argument');
  await refused(setExtraTime(db, teacher, { ...call, learnerId: 'nobody', extra: { percent: 25 } }), 'invalid-argument');
  await setExtraTime(db, teacher, { ...call, learnerId: 'mia', extra: { percent: 25 } });
  assert.equal((await assertSucceeds(getDoc(at(m, `extraTime/${scope}_mia`)))).get('percent'), 25);
  await assertSucceeds(getDoc(at(l, `extraTime/${scope}_leo`)));
  await assertFails(getDoc(at(l, `extraTime/${scope}_mia`)));
  await assertFails(getDocs(collection(l, `${C}/extraTime`)));
  await assertFails(setDoc(at(l, `extraTime/${scope}_leo`), { scope, itemId: 't1', learnerId: 'leo', minutes: 60 }));
  const owner = env.authenticatedContext('owner', { email: 'owner@x.test', email_verified: true }).firestore();
  await assertSucceeds(getDocs(collection(owner, `${C}/extraTime`)));
  await assertFails(deleteDoc(at(owner, `extraTime/${scope}_mia`)));

  // Mia has 45 minutes and a quarter: 57, the part of a minute counted as one. Leo has 45. The server gives one more for words on their way.
  await runExamForLearner(db, mia, { ...call, action: 'start' }); await runExamForLearner(db, leo, { ...call, action: 'start' });
  // It is private: a teacher who can only look at the class reads who has started, and nothing about anybody's time.
  assert.equal((await run('mia-u')).extra, undefined);
  await assertSucceeds(getDocs(collection(looks, `${C}/examRuns`))); await assertFails(getDocs(collection(looks, `${C}/extraTime`))); await assertFails(getDoc(at(looks, `extraTime/${scope}_mia`)));
  await assertSucceeds(getDocs(collection(helps, `${C}/extraTime`)));
  await begun('mia-u', 57.5 * MIN); await begun('leo-u', 45.5 * MIN);
  await assertSucceeds(mine()); await assertSucceeds(his());
  await begun('mia-u', 58.2 * MIN); await begun('leo-u', 46.2 * MIN);
  await assertFails(mine()); await assertFails(his());

  // Given while they write: at once, for that learner only, in the rules and when the test closes by itself.
  await setExtraTime(db, teacher, { ...call, learnerId: 'leo', extra: { minutes: 10 } });
  await assertSucceeds(his()); await assertFails(mine());
  assert.deepEqual(await runExamForLearner(db, leo, { ...call, action: 'submit', ifOver: true }).then((r) => r.submittedMs), null, 'Leo’s time isn’t over any more');
  assert.equal((await settleExam(db, teacher, call)).closed, 1, 'only Mia’s time is over');
  assert.equal((await run('leo-u')).submittedMs, null);
  // The time limit changed while they write: the percentage follows it.
  await setExtraTime(db, teacher, { ...call, learnerId: 'leo', extra: { percent: 100 } });
  await db.doc(`${C}/items/t1`).update({ 'exam.minutes': 30 }); await begun('leo-u', 60.5 * MIN); await assertSucceeds(his());
  await begun('leo-u', 61.2 * MIN); await assertFails(his());
  await setExtraTime(db, teacher, { ...call, learnerId: 'leo', extra: null });
  assert.equal((await db.doc(`${C}/extraTime/${scope}_leo`).get()).exists, false);
  await db.doc(`${C}/items/t1`).update({ 'exam.minutes': 45 }); await begun('leo-u', 5 * MIN); await assertSucceeds(his());

  // Handed in: nothing more can be written, and it can't be started or given time again.
  await runExamForLearner(db, leo, { ...call, action: 'submit' });
  await assertFails(his());
  assert.equal((await runExamForLearner(db, leo, { ...call, action: 'start' })).alreadyStarted, true);
  await refused(setExtraTime(db, teacher, { ...call, learnerId: 'leo', extra: { minutes: 5 } }), 'failed-precondition');

  // Marked, and nothing of it is a learner's to read before the release: no key, no marks, no score on their answer.
  assert.equal((await db.doc(`${C}/examMarks/${scope}_leo-u`).get()).get('tasks').a.score, 1);
  const hidden = async () => {
    await assertFails(getDoc(at(l, 'items/t1/tasks/a/private/key'))); await assertFails(getDoc(at(l, `examMarks/${scope}_leo-u`)));
    const own = (await assertSucceeds(getDoc(at(l, 'answers/a_leo-u')))).data(); assert.equal(own.score, undefined); assert.ok(!own.checked);
    await refused(assessTaskForLearner(db, leo, { classId: 'c1', itemId: 't1', taskId: 'a' }), 'permission-denied');
  };
  await hidden();
  await db.doc(`${C}/items/t1`).update({ examReleased: true }); await settleExam(db, teacher, { ...call, again: true });
  assert.equal((await assertSucceeds(getDoc(at(l, 'answers/a_leo-u')))).get('score'), 1);
  await assertSucceeds(getDoc(at(l, 'items/t1/tasks/a/private/key')));

  // Opened again for one learner: that one can write, for the minutes chosen, whatever extra time they have. Their results are hidden again.
  await reopenExam(db, teacher, { ...call, learnerUid: 'mia-u', submittedMs: (await run('mia-u')).submittedMs, minutes: 10 });
  // The minutes start when she presses Start, not when the teacher does (and nobody can write before that).
  assert.equal((await run('mia-u')).waits, 10); await assertFails(mine());
  await runExamForLearner(db, mia, { ...call, action: 'start' });
  const back = await run('mia-u'); // 57 minutes from a start 47 minutes ago
  assert.ok(Math.abs(back.startMs + 57 * MIN - (Date.now() + 10 * MIN)) < 20_000, 'ten minutes from now');
  await assertSucceeds(mine()); await assertFails(his());
  await assertFails(getDoc(at(m, 'items/t1/tasks/a/private/key')));

  // An exam made before is under the same rules, and can have extra time too.
  await put(`${C}/items/old`, { type: 'exam', exam: { minutes: 30 }, title: 'Old exam', hidden: false, locked: false });
  await setExtraTime(db, teacher, { classId: 'c1', scope: 'i_old', itemId: 'old', learnerId: 'mia', extra: { minutes: 15 } });
  await runExamForLearner(db, mia, { classId: 'c1', scope: 'i_old', action: 'start' });
  assert.equal((await db.doc(`${C}/extraTime/i_old_mia`).get()).get('minutes'), 15);

  // Self-practice done again: the server keeps the first try, a learner can't write one, and a right answer put right changes it.
  await put(`${C}/items/p1`, { type: 'practice', title: 'Homework', hidden: false, locked: false });
  await put(`${C}/items/p1/tasks/b`, { hidden: false, locked: false, content }); await put(`${C}/items/p1/tasks/b/private/key`, { g1: { kind: 'gap', answers: ['one'] }, g2: { kind: 'gap', answers: ['two'] } });
  const b = at(l, 'answers/b_leo-u'), work = { classId: 'c1', itemId: 'p1', taskId: 'b' }, saved = async () => (await db.doc(`${C}/answers/b_leo-u`).get()).data();
  const write = (more) => setDoc(b, { learnerUid: 'leo-u', learnerId: 'leo', itemId: 'p1', taskId: 'b', ...more }, { merge: true });
  await assertFails(write({ responses: { g1: 'one' }, first: { score: 2, total: 2, responses: {} } }));
  await assertSucceeds(write({ responses: { g1: 'one', g2: 'deux' } }));
  await assessTaskForLearner(db, leo, { ...work, action: 'check' }); assert.equal((await saved()).first, undefined, 'one try is not a first and a latest');
  await assessTaskForLearner(db, leo, { ...work, action: 'reset', all: true });
  assert.deepEqual((await saved()).first, { score: 1, total: 2, responses: { g1: 'one', g2: 'deux' } });
  await assertFails(updateDoc(b, { 'first.score': 2 }));
  await assertSucceeds(write({ responses: { g1: 'one', g2: 'two' } })); await assessTaskForLearner(db, leo, { ...work, action: 'check' });
  assert.equal((await saved()).score, 2); assert.equal((await saved()).first.score, 1);
  await db.doc(`${C}/items/p1/tasks/b/private/key`).update({ 'g2.answers': ['two', 'deux'] }); await remarkTask(db, work);
  assert.equal((await saved()).score, 2); assert.equal((await saved()).first.score, 2, 'the first try is marked again too');

  // What a learner always has (support) counts in a test they start, unless this test has its own. It is saved with the test when they start.
  await put(`${C}/support/leo`, { extra: 50 }); await put(`${C}/support/mia`, { size: 'XL' });
  await runExamForLearner(db, leo, { classId: 'c1', scope: 'i_old', action: 'start' });
  const leos = async () => (({ percent, minutes, always }) => ({ percent, minutes, always }))((await db.doc(`${C}/extraTime/i_old_leo`).get()).data() ?? {});
  assert.deepEqual(await leos(), { percent: 50, minutes: undefined, always: true });
  await db.doc(`${C}/examRuns/i_old_leo-u`).delete(); await setExtraTime(db, teacher, { classId: 'c1', scope: 'i_old', itemId: 'old', learnerId: 'leo', extra: { minutes: 5 } });
  await runExamForLearner(db, leo, { classId: 'c1', scope: 'i_old', action: 'start' });
  assert.deepEqual(await leos(), { percent: undefined, minutes: 5, always: undefined }); await setExtraTime(db, teacher, { classId: 'c1', scope: 'i_old', itemId: 'old', learnerId: 'leo', extra: null });
  await put(`${C}/items/new`, { type: 'exam', exam: { minutes: 30, test: true }, title: 'New test', hidden: false, locked: false });
  await runExamForLearner(db, mia, { classId: 'c1', scope: 'i_new', itemId: 'new', action: 'start' }); assert.equal((await db.doc(`${C}/extraTime/i_new_mia`).get()).exists, false);

  // Deleting the test takes the extra time with it, and leaves the other's.
  await db.doc(`${C}/items/t1`).delete(); await clearDeletedLesson(db, 'c1', 't1', {});
  assert.deepEqual((await db.collection(`${C}/extraTime`).get()).docs.map((d) => d.id), ['i_old_mia']);
  console.log('A test in self-practice: the rules and the server passed.');
} finally { await env.cleanup(); await deleteApp(app); }
