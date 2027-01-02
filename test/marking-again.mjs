// A right answer put right after learners have checked, against a disposable Firestore: their saved scores follow it,
// once the changes stop, and nothing else about their work changes (functions/learning/remark.js).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { assessTaskForLearner, runExamForLearner, settleExam } from '../functions/learning/assessment.js';
import { ASKED_MS, keyChanged, markAgain, markingStarts, remarkTask, SETTLED_MS } from '../functions/learning/remark.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const app = initializeApp({ projectId: 'demo-marking-again' }, 'marking-again'), db = getFirestore(app);
const root = db.doc('classes/c'), gap = (id) => ({ type: 'gap', attrs: { id, answers: [] } }), doc = (...content) => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
const writing = { type: 'writing', attrs: { id: 'w', points: 5 } }, right = (...answers) => ({ kind: 'gap', answers });
const say = (uid) => ({ uid, token: {} });
const answer = async (taskId, uid) => (await root.collection('answers').doc(`${taskId}_${uid}`).get()).data();
const note = async (itemId, taskId) => (await db.doc(`classes/c/items/${itemId}/private/remarked`).get()).data()?.tasks?.[taskId];
async function put(itemId, taskId, key, content = doc(gap('a'), gap('b'), writing), more = {}, item = {}) {
  await root.collection('items').doc(itemId).set({ type: 'lesson', hidden: false, locked: false, ...item });
  await db.doc(`classes/c/items/${itemId}/tasks/${taskId}`).set({ kind: 'task', content, hidden: false, locked: false, ...more });
  await db.doc(`classes/c/items/${itemId}/tasks/${taskId}/private/key`).set(key);
}
const writes = async (itemId, taskId, uid, responses, more = {}) => root.collection('answers').doc(`${taskId}_${uid}`).set({ learnerUid: uid, learnerId: 'L-' + uid, itemId, taskId, responses, checked: false, ...more });
const check = (itemId, taskId, uid) => assessTaskForLearner(db, say(uid), { classId: 'c', itemId, taskId }, 1000);
/** The answer key is saved, and the server hears of it. `during` happens while it waits for the changes to stop. */
async function correct(itemId, taskId, key, during) {
  const ref = db.doc(`classes/c/items/${itemId}/tasks/${taskId}/private/key`);
  await ref.set(key);
  let waited = 0;
  await keyChanged(db, { time: new Date().toISOString(), params: { classId: 'c', itemId, taskId }, data: { after: await ref.get() } }, async (ms) => { waited = ms; await during?.(ref); });
  return waited;
}
try {
  await root.set({ teacherId: 'ada' });
  for (const u of ['mia', 'leo', 'ana', 'tom']) await root.collection('members').doc(u).set({ learnerId: 'L-' + u, displayName: u });

  // A lesson.
  const key = { a: right('wentt'), b: right('saw'), w: { kind: 'writing', model: '' } }, better = { ...key, a: right('went') };
  await put('l', 't', key);
  await writes('l', 't', 'mia', { a: 'went', b: 'saw', w: 'My day.' }); await writes('l', 't', 'leo', { a: 'wentt', b: 'saw' }); await writes('l', 't', 'ana', { a: 'gone', b: 'saw' }); await writes('l', 't', 'tom', { a: 'went' });
  for (const u of ['mia', 'leo', 'ana']) await check('l', 't', u);
  const marks = { w: { score: 4, max: 5, comment: 'Lovely.' } }, corrections = { a: { status: 'open', at: 5 } };
  await root.collection('answers').doc('t_mia').update({ marks, corrections, waiting: false });
  const before = Object.fromEntries(await Promise.all(['mia', 'leo', 'ana', 'tom'].map(async (u) => [u, await answer('t', u)])));
  assert.deepEqual([before.mia.score, before.leo.score, before.ana.score], [1, 2, 1]);
  assert.equal(await correct('l', 't', better), SETTLED_MS);
  const after = Object.fromEntries(await Promise.all(['mia', 'leo', 'ana', 'tom'].map(async (u) => [u, await answer('t', u)])));
  assert.deepEqual(after.mia, { ...before.mia, score: 2 }, 'only the score: the answers, marks, comments, corrections and times stay');
  assert.deepEqual(after.leo, { ...before.leo, score: 1 });
  assert.deepEqual([after.ana, after.tom], [before.ana, before.tom], 'the same score, or not checked yet: not written');
  assert.deepEqual([(await note('l', 't')).changed, (await note('l', 't')).exam], [2, null]);
  // Nothing different: no word to the teacher.
  const heard = (await note('l', 't')).at;
  await correct('l', 't', { ...better, a: { ...right('went'), feedback: 'Well done.' } });
  assert.ok((await note('l', 't')).at.isEqual(heard));
  // Still being changed: the last change has the turn.
  await correct('l', 't', { ...key, a: right('g') }, (ref) => ref.set({ ...key, a: right('gone') }));
  assert.equal((await answer('t', 'mia')).score, 2, 'half-way through typing nobody is marked');
  await correct('l', 't', { ...key, a: right('gone', 'went') });
  assert.deepEqual([(await answer('t', 'mia')).score, (await answer('t', 'ana')).score, (await answer('t', 'leo')).score], [2, 2, 1]);
  // A learner who starts again meanwhile keeps their new start.
  await root.collection('answers').doc('t_ana').update({ checked: false, responses: { a: 'x' } });
  await correct('l', 't', { ...key, a: right('went') });
  assert.deepEqual([(await answer('t', 'ana')).checked, (await answer('t', 'ana')).responses], [false, { a: 'x' }]);
  // A question with no right answer any more counts for nobody.
  await correct('l', 't', { a: { ...right('went'), ungraded: true }, b: right('saw'), w: key.w });
  assert.deepEqual([(await answer('t', 'mia')).score, (await answer('t', 'mia')).total, (await answer('t', 'mia')).ungradedIds], [1, 1, ['a']]);
  // The lesson says its scores are old ones from the change until they are right (src/lib/markingAgain.ts), and only then.
  const said = async () => (await db.doc('classes/c/items/l').get()).get('remarking')?.t, K = db.doc('classes/c/items/l/tasks/t/private/key'), at = { classId: 'c', itemId: 'l', taskId: 't' };
  let meanwhile; await correct('l', 't', { ...key, a: right('gone') }, async () => { meanwhile = await said(); });
  assert.ok(meanwhile.at); assert.equal(await said(), undefined, 'marked: the scores show again'); assert.equal((await answer('t', 'mia')).score, 1);
  // Accept this answer: said in the same write as the key, and marked sooner. Undone in the meantime: the first turn leaves it said, the second ends it.
  const accept = () => db.doc('classes/c/items/l').update({ 'remarking.t': { at: new Date(), asked: true } });
  await accept();
  const sooner = await correct('l', 't', { ...key, a: right('gone', 'went') }, async (ref) => { await accept(); await ref.set({ ...key, a: right('gone') }); });
  assert.equal(sooner, ASKED_MS); assert.ok(await said(), 'the scores are old ones until the last change is marked');
  assert.equal(await markingStarts(db, at, { ...key, a: right('gone', 'went') }), null, 'a change heard of late has no turn');
  await correct('l', 't', { ...key, a: right('gone') }); assert.deepEqual([await said(), (await answer('t', 'mia')).score], [undefined, 1]);
  // Changed while the work is being marked: marked with the last key, and not called done before.
  await accept(); await K.set({ ...key, a: right('went') }); const turn = markAgain(db, at); await K.set({ ...key, a: right('gone', 'went') }); await turn;
  assert.deepEqual([(await answer('t', 'mia')).score, await said()], [2, undefined]);
  // Nobody has answered: it doesn't even wait. A change heard of long after isn't acted on.
  await put('l', 'new', key);
  assert.equal(await correct('l', 'new', better), 0);
  await keyChanged(db, { time: '2020-01-01T00:00:00Z', params: {}, data: { after: { exists: true } } });

  // A form or writing with nothing in it is never handed in, and one that was closed that way opens again.
  const form = { type: 'tt', attrs: { id: 'f', kind: 'plan', mode: 'complete', data: {} } };
  await put('l', 'form', {}, { type: 'doc', content: [form] });
  await writes('l', 'form', 'mia', {}); await writes('l', 'form', 'leo', { f: { fields: { aim: 'Gist' } } });
  await assert.rejects(check('l', 'form', 'mia'), (e) => e.code === 'failed-precondition');
  assert.equal((await answer('form', 'mia')).checked, false);
  await check('l', 'form', 'leo');
  assert.equal((await answer('form', 'leo')).checked, true);
  const reopen = (uid) => assessTaskForLearner(db, say(uid), { classId: 'c', itemId: 'l', taskId: 'form', action: 'reset' }, 2000);
  await assert.rejects(reopen('leo'), (e) => e.code === 'permission-denied', 'one with words in it stays handed in');
  await root.collection('answers').doc('form_mia').update({ checked: true, submittedAt: 5, attempts: 1, score: 0, total: 0, toMark: [], waiting: false });
  await reopen('mia');
  const opened = await answer('form', 'mia');
  assert.deepEqual([opened.checked, opened.submittedAt, opened.attempts], [false, undefined, undefined]);

  // Checked part by part: the score is of what each part held when it was checked.
  const part = (id, q) => ({ type: 'subTask', attrs: { id }, content: [{ type: 'paragraph', content: [gap(q)] }] });
  await put('l', 'p', { a: right('x'), b: right('y') }, { type: 'doc', content: [part('s1', 'a'), part('s2', 'b')] });
  await writes('l', 'p', 'mia', { a: 'later', b: 'y' }, { checked: true, checkedParts: ['s1', 's2'], checkedResponses: { a: 'first', b: 'y' }, score: 1, total: 2 });
  await correct('l', 'p', { a: right('first'), b: right('y') });
  assert.deepEqual([(await answer('p', 'mia')).score, (await answer('p', 'mia')).responses], [2, { a: 'later', b: 'y' }]);

  // An exam: only beside it until the results are released.
  await put('e', 'x', key, undefined, {}, { type: 'exam', exam: { minutes: null } });
  const beside = async (u) => (await root.collection('examMarks').doc(`i_e_${u}`).get()).data().tasks.x;
  for (const [u, a] of [['mia', 'went'], ['leo', 'wentt']]) { await runExamForLearner(db, say(u), { classId: 'c', scope: 'i_e', action: 'start' }); await writes('e', 'x', u, { a, b: 'saw' }); await runExamForLearner(db, say(u), { classId: 'c', scope: 'i_e', action: 'submit' }); }
  await root.collection('examMarks').doc('i_e_mia').update({ given: { x: { marks } } });
  await correct('e', 'x', better);
  assert.deepEqual([(await beside('mia')).score, (await beside('leo')).score, (await beside('mia')).blank], [2, 1, { w: 5 }]);
  assert.deepEqual((await root.collection('examMarks').doc('i_e_mia').get()).get('given'), { x: { marks } });
  const held = await answer('x', 'mia');
  assert.deepEqual([held.checked, 'score' in held], [false, false], 'the learner’s own answer says nothing yet');
  assert.deepEqual([(await note('e', 'x')).changed, (await note('e', 'x')).exam], [2, 'private']);
  // Released: the learners' answers follow too, and the teacher is told that they can see it.
  await db.doc('classes/c/items/e').update({ examReleased: true });
  await settleExam(db, say('ada'), { classId: 'c', scope: 'i_e', again: true });
  assert.equal((await answer('x', 'mia')).score, 2);
  await correct('e', 'x', { ...key, a: right('wentt', 'went') });
  assert.deepEqual([(await answer('x', 'leo')).score, (await beside('leo')).score, (await note('e', 'x')).changed, (await note('e', 'x')).exam], [2, 2, 1, 'released']);
  // Taken back, put right, and released again: what learners see is right again only then.
  await db.doc('classes/c/items/e').update({ examReleased: false });
  await correct('e', 'x', key);
  assert.deepEqual([(await answer('x', 'mia')).score, (await beside('mia')).score], [2, 1]);
  await db.doc('classes/c/items/e').update({ examReleased: true });
  await settleExam(db, say('ada'), { classId: 'c', scope: 'i_e', again: true });
  assert.equal((await answer('x', 'mia')).score, 1);

  // Self-practice opened again: writing and files stay, the teacher keeps what was handed in with its mark, and a new
  // version waits for a mark of its own (functions/learning/versions.js).
  const again = (taskId, uid) => assessTaskForLearner(db, say(uid), { classId: 'c', itemId: 'sp', taskId, action: 'reset', all: true }, 2000);
  const handIn = (taskId, uid, at) => assessTaskForLearner(db, say(uid), { classId: 'c', itemId: 'sp', taskId }, at);
  const file = (id) => ({ files: [{ id, name: id + '.txt', parts: 1 }] }), upload = { type: 'upload', attrs: { id: 'u' } };
  await put('sp', 's', { ...key, a: right('went') }, doc(gap('a'), gap('b'), writing, upload), {}, { type: 'practice' });
  const kept = { status: 'open', before: 'My day.', at: 5 }, seven = { score: 4, max: 5, comment: 'Lovely.' };
  await writes('sp', 's', 'mia', { a: 'went', b: 'x', w: 'My day.', u: file('f1') });
  await handIn('s', 'mia', 1000);
  await root.collection('answers').doc('s_mia').update({ 'marks.w': seven, 'corrections.w': kept });
  assert.deepEqual((await again('s', 'mia')).responses, { w: 'My day.', u: file('f1') }, 'the words and files stay, the gaps are empty');
  const open = await answer('s', 'mia');
  assert.deepEqual([open.checked, open.waiting, open.marks, open.corrections, open.handedIn.responses.u, open.handedIn.score], [false, true, { w: seven }, { w: kept }, file('f1'), 1], 'the file handed in still waits, and nothing given is lost');
  // The teacher marks the file while the learner is changing their work. Only the writing is changed.
  await root.collection('answers').doc('s_mia').update({ 'marks.u': seven, waiting: false, responses: { a: 'went', b: 'saw', w: 'My new day.', u: file('f1') } });
  await handIn('s', 'mia', 3000);
  const second = await answer('s', 'mia');
  assert.deepEqual([second.waiting, second.marks, second.corrections, 'handedIn' in second, second.score], [true, { u: seven }, {}, false, 2]);
  assert.deepEqual(second.earlier, { w: [{ response: 'My day.', mark: seven, correction: kept, submittedAt: 1000, at: 3000 }] });
  // Opened again and handed in as it was: nothing to mark twice.
  await root.collection('answers').doc('s_mia').update({ 'marks.w': seven, waiting: false });
  await again('s', 'mia'); await handIn('s', 'mia', 4000);
  const same = await answer('s', 'mia');
  assert.deepEqual([same.waiting, same.marks, same.earlier.w.length], [false, { u: seven, w: seven }, 1]);
  // Emptied before versions were kept: the mark is for words that have gone.
  await writes('sp', 's', 'leo', { w: 'All new.' }, { attempts: 1, marks: { w: seven }, toMark: [], waiting: false });
  await handIn('s', 'leo', 3000);
  assert.deepEqual([(await answer('s', 'leo')).waiting, (await answer('s', 'leo')).marks, (await answer('s', 'leo')).earlier.w[0].response], [true, {}, null]);
  // Only questions with right answers: as before.
  await writes('sp', 's', 'ana', { a: 'went' });
  await handIn('s', 'ana', 1000); await again('s', 'ana');
  assert.deepEqual([(await answer('s', 'ana')).responses, 'handedIn' in (await answer('s', 'ana')), (await answer('s', 'ana')).waiting], [{}, false, false]);

  // A class of 200.
  await put('big', 'many', key);
  let batch = db.batch();
  for (let n = 0; n < 200; n++) batch.set(root.collection('answers').doc(`many_u${n}`), { learnerUid: `u${n}`, learnerId: `L${n}`, itemId: 'big', taskId: 'many', responses: { a: n % 2 ? 'went' : 'gone', b: 'saw' }, checked: true, score: 1, total: 2, toMark: [], ungradedIds: [], waiting: false, submittedAt: 1 });
  await batch.commit();
  await db.doc('classes/c/items/big/tasks/many/private/key').set(better);
  const from = Date.now(), done = await remarkTask(db, { classId: 'c', itemId: 'big', taskId: 'many' }), took = Date.now() - from;
  assert.deepEqual(done, { changed: 100, exam: null });
  const all = (await root.collection('answers').where('taskId', '==', 'many').get()).docs.map((d) => d.data());
  assert.equal(all.filter((d) => d.score === (d.responses.a === 'went' ? 2 : 1)).length, 200);
  assert.deepEqual(await remarkTask(db, { classId: 'c', itemId: 'big', taskId: 'many' }), { changed: 0, exam: null }, 'again changes nothing');
  assert.ok(took < 60_000);
  console.log(`PASS marking again: scores follow the right answers, once, and nothing else changes (200 learners in ${took} ms).`);
} finally { await deleteApp(app); }
