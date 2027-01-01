// Against a disposable Firestore: a lesson that is hidden or locked, or whose topic is, takes nothing new from its
// learners, in the rules and on the server. One being taught takes it, and an exam that has started can be finished.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore } = need('firebase-admin/firestore');
const { assessTaskForLearner, runExamForLearner, resubmitCorrectionForLearner } = await import('../functions/learning/assessment.js');
const { saveAnonymousSurvey } = await import('../functions/learning/survey.js');
const { markClosedLesson } = await import('../functions/learning/lesson-closed.js');

// The rules as they are while an older page may still not name its lesson, and after that.
const rules = readFileSync('firestore.rules', 'utf8'), WHEN = 'timestamp.date(2027, 1, 15)';
assert.equal(rules.split(WHEN).length, 2, 'one date ends what an older page may leave out');
const projectId = 'demo-closed-lessons';
const envFor = (id, date) => initializeTestEnvironment({ projectId: id, firestore: { rules: rules.replace(WHEN, date) } });
const app = initializeApp({ projectId }, 'closed-lessons'), db = getFirestore(app);
const env = await envFor(projectId, 'timestamp.date(2020, 1, 1)');
const auth = { uid: 'learner', token: {} };
const refused = (run, code) => assert.rejects(run, (e) => e.code === code || e.code === 'functions/' + code);
try {
  const put = (path, data) => db.doc(path).set(data), C = 'classes/c1';
  await put('users/owner', { role: 'teacher' }); await put('users/learner', { role: 'learner', classId: 'c1', learnerId: 'mia' });
  await put(C, { teacherId: 'owner', status: 'active' }); await put(`${C}/live/state`, { teaching: false });
  await put(`${C}/members/learner`, { learnerId: 'mia', displayName: 'Mia' });
  for (const id of ['a', 'xa', 'xt']) await db.doc(`${C}/answers/${id}_learner`).delete();
  await put(`${C}/topics/t1`, { name: 'Unit 1', hidden: false, locked: false });
  await put(`${C}/items/i1`, { type: 'lesson', hidden: false, locked: false, topicId: 't1' });
  await put(`${C}/items/i1/tasks/a`, { hidden: false, locked: false, content: {} });
  await put(`${C}/items/x1`, { type: 'exam', hidden: false, locked: false, topicId: 't1', exam: { minutes: 30 } });
  await put(`${C}/items/x1/tasks/xa`, { hidden: false, locked: false, content: {} });
  await put(`${C}/items/i1/tasks/xt`, { hidden: false, locked: false, content: {}, exam: { minutes: null } });
  await put(`${C}/items/cards`, { type: 'flashcards', hidden: false, locked: false, topicId: 't1' });
  const mia = env.authenticatedContext('learner', { email: 'mia.c1@learners.lesson-lit.firebaseapp.com' }).firestore(), at = (path) => doc(mia, `${C}/${path}`);
  let n = Date.now();
  const answer = (itemId, taskId) => ({ learnerUid: 'learner', learnerId: 'mia', itemId, taskId, responses: { q: 'word ' + ++n }, checked: false });
  const write = { // everything a learner adds in lesson i1
    'an answer': () => setDoc(at('answers/a_learner'), answer('i1', 'a')),
    'a named survey answer': () => setDoc(at('surveyResponses/s1_learner'), { surveyId: 's1', uid: 'learner', learnerId: 'mia', itemId: 'i1', taskId: 'a', answers: { q: ++n } }),
    'cards in a lesson': () => setDoc(at('deckProgress/n_d1_learner'), { uid: 'learner', learnerId: 'mia', deckKey: 'n_d1', itemId: 'i1', cards: { c: ++n } }),
    'a file': () => setDoc(at('files/f' + ++n), { owner: 'learner', learnerId: 'mia', taskId: 'a', itemId: 'i1', name: 'a.txt', type: 'text/plain', size: 3, parts: 1 }),
    'part of a file': () => setDoc(at(`files/f${++n}_p0`), { owner: 'learner', part: 0, data: 'YWJj', itemId: 'i1' }),
    'a post': () => setDoc(at('boards/a_b1/posts/p' + ++n), { byUid: 'learner', byName: 'Mia', text: 'Hello', itemId: 'i1' }),
    'a card drawn together': () => setDoc(at('picks/a_p1'), { taskId: 'a', itemId: 'i1', pickId: 'p1', h: [], b: [], seq: ++n, by: 'Mia' }),
    'feedback to a classmate': () => setDoc(at('feedback/a_b_mia'), { taskId: 'a', itemId: 'i1', blockId: 'b', from: 'mia', fromUid: 'learner', to: 'leo', ratings: { r: ++n } }),
    'a set of cards': () => setDoc(at('deckProgress/i_cards_learner'), { uid: 'learner', learnerId: 'mia', deckKey: 'i_cards', cards: { c: ++n } }),
  };
  const all = async (expect, note, not = []) => { for (const [what, go] of Object.entries(write)) if (!not.includes(what)) { try { await expect(go()); } catch (e) { throw Error(`${what}, ${note}: ${e.message}`); } } };
  const open = { hidden: false, locked: false };
  await all(assertSucceeds, 'open');
  const survey = (extra = {}) => saveAnonymousSurvey(db, 'learner', { classId: 'c1', surveyId: 'an' + ++n, itemId: 'i1', taskId: 'a', answers: { q: 1 }, ...extra });
  await survey();
  for (const shut of [{ hidden: true }, { locked: true }]) {
    for (const i of ['i1', 'cards']) await db.doc(`${C}/items/${i}`).update({ ...open, ...shut });
    await all(assertFails, JSON.stringify(shut)); await refused(survey(), 'failed-precondition');
    for (const i of ['i1', 'cards']) await db.doc(`${C}/items/${i}`).update(open);
    await all(assertSucceeds, 'open again'); await survey();
    // A task alone.
    await db.doc(`${C}/items/i1/tasks/a`).update({ ...open, ...shut }); await assertFails(write['an answer']()); await refused(survey(), 'failed-precondition');
    await db.doc(`${C}/items/i1/tasks/a`).update(open);
    // The topic it is in, unless the lesson is being taught or was a moment ago.
    await db.doc(`${C}/topics/t1`).update({ ...open, ...shut }); await all(assertFails, 'in a closed topic'); await refused(survey(), 'failed-precondition');
    for (const live of [{ teaching: true, itemId: 'i1', updatedAt: new Date() }, { teaching: false, itemId: 'i1', updatedAt: new Date(Date.now() - 3600e3) }]) {
      await put(`${C}/live/state`, live); await all(assertSucceeds, 'taught now', ['a set of cards']); await survey();
    }
    await put(`${C}/live/state`, { teaching: false, itemId: 'i1', updatedAt: new Date(Date.now() - 24 * 3600e3) }); await all(assertFails, 'taught yesterday');
    await db.doc(`${C}/topics/t1`).update(open);
  }
  // Without the lesson's name, nothing is taken.
  await assertFails(setDoc(at('files/nameless'), { owner: 'learner', name: 'a.txt', parts: 1 })); await refused(saveAnonymousSurvey(db, 'learner', { classId: 'c1', surveyId: 'nameless', answers: { q: 1 } }, Date.UTC(2027, 1, 1)), 'failed-precondition');
  // A correction the teacher asked for waits for the lesson too.
  await db.doc(`${C}/answers/a_learner`).update({ corrections: { q: { status: 'open' } } });
  await db.doc(`${C}/items/i1`).update({ locked: true }); await refused(resubmitCorrectionForLearner(db, auth, { classId: 'c1', taskId: 'a', questionId: 'q' }), 'failed-precondition');
  await db.doc(`${C}/items/i1`).update(open); await resubmitCorrectionForLearner(db, auth, { classId: 'c1', taskId: 'a', questionId: 'q' });

  // Exams. One that hasn't started can't be started or written in. One that has keeps what is written, and is handed in.
  for (const [scope, item, task, minutes] of [['i_x1', 'x1', 'xa', 30], ['t_xt', 'i1', 'xt', null]]) {
    const writes = () => setDoc(at(`answers/${task}_learner`), answer(item, task)), exam = (action, extra = {}) => runExamForLearner(db, auth, { classId: 'c1', scope, itemId: item, action, ...extra });
    for (const [where, shut] of [[`items/${item}`, { locked: true }], [`items/${item}`, { hidden: true }], ['topics/t1', { locked: true }]]) {
      await put(`${C}/live/state`, { teaching: false });
      await db.doc(`${C}/examRuns/${scope}_learner`).delete();
      await db.doc(`${C}/${where}`).update(shut);
      await assertFails(writes()); await refused(exam('start'), 'permission-denied'); await refused(exam('submit'), 'permission-denied');
      await db.doc(`${C}/${where}`).update(open);
      await exam('start'); await assertSucceeds(writes());
      await db.doc(`${C}/${where}`).update(shut);
      await assertSucceeds(writes());
      if (minutes) {
        await db.doc(`${C}/examRuns/${scope}_learner`).update({ startMs: Date.now() - (minutes + 2) * 60e3 }); await assertFails(writes());
      }
      assert.ok((await exam('submit', { ifOver: !!minutes })).submittedMs, 'a closed exam is still handed in');
      await assertFails(writes());
      await db.doc(`${C}/${where}`).update(open);
    }
  }

  // An archived class is over: nothing is taken, not in a test that has started either. What was checked is still read, and so are
  // shared results; a test that has started can be handed in with what it holds. Restored, the class goes on.
  const clear = async () => { for (const k of ['answers/a_learner', 'answers/xa_learner', 'answers/xt_learner', 'examRuns/i_x1_learner', 'examRuns/t_xt_learner']) await db.doc(`${C}/${k}`).delete(); };
  const gap = (id) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id } }] }] }), look = (taskId, action = 'check', itemId = 'i1') => assessTaskForLearner(db, auth, { classId: 'c1', itemId, taskId, action });
  for (const [i, k] of [['i1', 'a'], ['i1', 'done'], ['x1', 'xa']]) { await put(`${C}/items/${i}/tasks/${k}`, { ...open, content: gap('q'), afterCheck: 'retry' }); await put(`${C}/items/${i}/tasks/${k}/private/key`, { q: { kind: 'gap', answers: ['went'] } }); }
  await clear(); await put(`${C}/answers/done_learner`, answer('i1', 'done')); assert.equal((await look('done')).checked, true);
  await assertSucceeds(write['an answer']());
  const exam = (action) => runExamForLearner(db, auth, { classId: 'c1', scope: 'i_x1', itemId: 'x1', action }), inExam = () => setDoc(at('answers/xa_learner'), answer('x1', 'xa'));
  await refused(db.doc(C).update({ status: 'archived' }).then(() => exam('start')), 'permission-denied'); await db.doc(C).update({ status: 'active' });
  await exam('start'); await assertSucceeds(inExam());
  await db.doc(C).update({ status: 'archived' });
  await all(assertFails, 'archived'); await assertFails(inExam()); await refused(survey(), 'failed-precondition');
  await refused(look('a'), 'permission-denied'); await refused(look('done', 'reset'), 'permission-denied'); assert.equal((await look('done')).key.q.answers[0], 'went', 'checked work is still read');
  await db.doc(`${C}/answers/a_learner`).update({ corrections: { q: { status: 'open' } } }); await refused(resubmitCorrectionForLearner(db, auth, { classId: 'c1', taskId: 'a', questionId: 'q' }), 'failed-precondition');
  assert.ok((await exam('submit')).submittedMs); await db.doc(`${C}/items/x1`).update({ examReleased: true }); assert.equal((await look('xa', 'check', 'x1')).checked, true, 'shared results are still read');
  await db.doc(C).update({ status: 'active' }); await db.doc(`${C}/answers/a_learner`).delete(); await assertSucceeds(write['an answer']()); assert.equal((await look('a')).checked, true); await db.doc(`${C}/items/i1/tasks/done`).delete();

  // The copies learners share hear about it, for every task of the lesson, with its versions as one.
  await put(`${C}/items/i1/tasks/b`, { hidden: false, locked: false, family: 'a' });
  const told = [], realtime = { ref: (path) => ({ update: async (v) => told.push([path, v]) }) };
  await db.doc(`${C}/items/i1`).update({ locked: true }); await markClosedLesson(db, realtime, 'c1', 'i1');
  await db.doc(`${C}/items/i1`).update(open); await markClosedLesson(db, realtime, 'c1', 'i1');
  assert.deepEqual(told, [['copies/c1', { 'a/shut': true, 'xt/shut': true }], ['copies/c1', { 'a/shut': null, 'xt/shut': null }]]);
  assert.equal(await markClosedLesson(db, realtime, 'c1', 'gone'), 0);
} finally { await env.cleanup(); await deleteApp(app); }

// A page opened before the release doesn't say which lesson a file or a post is in. Its learner's answers are held to the lesson all the same.
const older = await envFor('demo-closed-lessons-older', 'timestamp.date(2100, 1, 1)');
try {
  await older.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'classes/c1'), { teacherId: 'owner' }); await setDoc(doc(d, 'classes/c1/members/learner'), { learnerId: 'mia' });
    await setDoc(doc(d, 'classes/c1/items/i1'), { type: 'lesson', hidden: false, locked: true }); await setDoc(doc(d, 'classes/c1/items/i1/tasks/a'), { hidden: false, locked: false });
  });
  const mia = older.authenticatedContext('learner', { email: 'mia.c1@learners.lesson-lit.firebaseapp.com' }).firestore();
  await assertSucceeds(setDoc(doc(mia, 'classes/c1/files/f1'), { owner: 'learner', learnerId: '', taskId: '', name: 'a.txt', type: 'text/plain', size: 1, parts: 1 }));
  await assertSucceeds(setDoc(doc(mia, 'classes/c1/picks/a_p'), { taskId: 'a', pickId: 'p', h: [], b: [], seq: 1, by: 'Mia' }));
  await assertSucceeds(setDoc(doc(mia, 'classes/c1/deckProgress/n_d_learner'), { uid: 'learner', learnerId: 'mia', deckKey: 'n_d', cards: {} }));
  await assertFails(setDoc(doc(mia, 'classes/c1/deckProgress/i_i1_learner'), { uid: 'learner', learnerId: 'mia', deckKey: 'i_i1', cards: {} }));
  await assertFails(setDoc(doc(mia, 'classes/c1/answers/a_learner'), { learnerUid: 'learner', learnerId: 'mia', itemId: 'i1', taskId: 'a', responses: {}, checked: false }));
  await assertSucceeds(deleteDoc(doc(mia, 'classes/c1/files/f1')));
} finally { await older.cleanup(); }
console.log('PASS a closed lesson takes no new answers; taught, it does; an exam that has started is finished and handed in.');
