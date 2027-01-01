// The end of a live lesson takes in everything its learners have answered (functions/learning/taken-in.js), and the
// learner can still finish it and hand it in, with their first try unused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { takeIn, takeInMine } from '../functions/learning/taken-in.js';
import { assessTaskForLearner } from '../functions/learning/assessment.js';
import { asHandedIn, sentAsItIs, versionsOf } from '../src/lib/versions.ts';
import { build } from 'esbuild';

const bundle = await build({ entryPoints: [new URL('../src/lib/lessonWork.ts', import.meta.url).pathname], bundle: true, platform: 'neutral', format: 'esm', write: false, logLevel: 'error', external: ['firebase/*'] });
const { tasksDone } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const part = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
const GONE = (v) => v?.constructor?.name === 'DeleteTransform';
function firestore(docs) {
  const doc = (path) => ({ path, id: path.split('/').pop(), collection: (c) => col(`${path}/${c}`), get: async () => snap(path) });
  const snap = (path) => ({ id: path.split('/').pop(), ref: doc(path), exists: path in docs, data: () => docs[path], get: (k) => part(docs[path], k) });
  const list = (path, keep = () => true) => ({ docs: Object.keys(docs).filter((p) => p.startsWith(path + '/') && !p.slice(path.length + 1).includes('/')).map(snap).filter(keep) });
  const col = (path) => ({ doc: (id) => doc(`${path}/${id}`), get: async () => list(path), where: (f, _op, v) => ({ get: async () => list(path, (d) => d.get(f) === v) }) });
  return { doc, runTransaction: (fn) => fn({ get: (r) => r.get(), set: (r, v) => { docs[r.path] = v; }, update: (r, v) => { docs[r.path] = Object.fromEntries(Object.entries({ ...docs[r.path], ...v }).filter(([, x]) => !GONE(x))); } }) };
}
const gap = (id) => ({ type: 'gap', attrs: { id } }), body = (...content) => ({ type: 'doc', content });
const gaps = { kind: 'task', content: body(gap('a'), gap('b')) }, gapsKey = { a: { kind: 'gap', answers: ['went'] }, b: { kind: 'gap', answers: ['saw'] } };
const write = { kind: 'task', content: body({ type: 'writing', attrs: { id: 'w' } }) }, writeKey = { w: { kind: 'writing', model: '' } };

function lesson(tasks = { t: [gaps, gapsKey], w: [write, writeKey] }, item = {}) {
  const docs = { 'classes/c': {}, 'classes/c/items/l': { type: 'lesson', ...item }, 'classes/c/live/state': { teaching: false, itemId: 'l' } };
  for (const [id, [task, key]] of Object.entries(tasks)) { docs[`classes/c/items/l/tasks/${id}`] = task; docs[`classes/c/items/l/tasks/${id}/private/key`] = key; }
  for (const u of ['mia', 'leo']) { docs[`classes/c/members/${u}`] = { learnerId: `L-${u}` }; docs[`classes/c/attendance/l_${u}`] = { minutes: 1 }; }
  const say = (u, t, responses, more = {}) => { docs[`classes/c/answers/${t}_${u}`] = { learnerUid: u, learnerId: `L-${u}`, itemId: 'l', taskId: t, responses, checked: false, ...more }; };
  return { docs, db: firestore(docs), say, of: (u, t = 't') => docs[`classes/c/answers/${t}_${u}`] };
}
const check = (s, uid, taskId, now) => assessTaskForLearner(s.db, { uid }, { classId: 'c', itemId: 'l', taskId }, now);

test('what was answered is the teacher’s, and nothing is closed for the learner', async () => {
  const s = lesson();
  s.say('mia', 't', { a: 'went' }); s.say('mia', 'w', { w: 'We went to the sea.' }); s.say('leo', 't', { a: '' });
  assert.equal(await takeIn(s.db, 'c', 'l', { now: 100 }), 2);
  const t = s.of('mia'), w = s.of('mia', 'w');
  assert.deepEqual([t.checked, t.attempts, t.takenIn, t.handedIn], [false, undefined, 100, { responses: { a: 'went' }, score: 1, total: 2 }]);
  assert.deepEqual([w.checked, w.toMark, w.waiting], [false, ['w'], true]);
  assert.equal(s.of('leo').takenIn, undefined, 'a task with nothing in it stays not done');
  const teacher = asHandedIn(t);
  assert.deepEqual([teacher.checked, teacher.score, teacher.total, teacher.changing], [true, 1, 2, false]);
  // The same count for the learner and the teacher.
  const units = [{ t: ['t'] }, { t: ['w'] }];
  assert.deepEqual([tasksDone(units, [t, w]), tasksDone(units, [t, w].map(asHandedIn)), tasksDone(units, [s.of('leo')])], [{ done: 2, of: 2 }, { done: 2, of: 2 }, { done: 0, of: 2 }]);
  const before = { ...s.docs };
  assert.equal(await takeIn(s.db, 'c', 'l', { now: 200 }), 0, 'ending again writes nothing');
  assert.deepEqual(s.docs, before);
});

test('a learner who goes on and hands in has it as their first try, and the newest version counts', async () => {
  const s = lesson();
  s.say('mia', 't', { a: 'went' }); s.say('mia', 'w', { w: 'We went' });
  await takeIn(s.db, 'c', 'l', { now: 100 });
  s.of('mia').responses = { a: 'went', b: 'saw' }; s.of('mia', 'w').responses = { w: 'We went to the sea.' };
  assert.equal(sentAsItIs(s.of('mia')), false);
  await check(s, 'mia', 't', 200); await check(s, 'mia', 'w', 200);
  const t = s.of('mia'), w = s.of('mia', 'w');
  assert.deepEqual([t.checked, t.attempts, t.score, t.total, t.takenIn, t.handedIn], [true, 1, 2, 2, undefined, undefined]);
  assert.deepEqual([w.checked, w.attempts, w.waiting, w.earlier ?? {}, versionsOf(w, 'w', [])], [true, 1, true, {}, []], 'half a text nobody has marked isn’t an earlier version');
});

test('a mark stays with the words it was given for', async () => {
  const s = lesson();
  s.say('mia', 'w', { w: 'We went' }); await takeIn(s.db, 'c', 'l', { now: 100 });
  s.of('mia', 'w').marks = { w: { score: 3, comment: 'Write more.' } }; s.of('mia', 'w').responses = { w: 'We went to the sea.' };
  // The lesson goes on another day, and ends again.
  assert.equal(await takeIn(s.db, 'c', 'l', { now: 200 }), 1);
  const w = s.of('mia', 'w');
  assert.deepEqual([w.marks, w.earlier.w[0].response, w.earlier.w[0].mark.score, w.waiting, w.handedIn.responses.w], [{}, 'We went', 3, true, 'We went to the sea.']);
});

test('not an exam, self-practice, a game, somebody else’s task, or a learner who never came', async () => {
  for (const type of ['exam', 'practice', 'homework']) { const s = lesson(undefined, { type }); s.say('mia', 't', { a: 'went' }); assert.equal(await takeIn(s.db, 'c', 'l'), 0, type); }
  const s = lesson({
    exam: [{ ...gaps, exam: { minutes: 5 } }, gapsKey], other: [{ ...gaps, restricted: true, allowed: ['L-leo'] }, gapsKey],
    game: [{ kind: 'task', content: body({ type: 'miniGame', attrs: { id: 'g' } }) }, {}], t: [gaps, gapsKey],
  });
  s.say('mia', 'exam', { a: 'went' }); s.say('mia', 'other', { a: 'went' }); s.say('mia', 'game', { g: { score: 20 } }); s.say('mia', 't', { pause_m1_2: 'a line for myself' });
  s.docs['classes/c/members/zoe'] = { learnerId: 'L-zoe' }; s.say('zoe', 't', { a: 'went' }, { updatedAt: { toMillis: () => 50 } });
  assert.equal(await takeIn(s.db, 'c', 'l', { since: 60 }), 0);
  assert.equal(await takeIn(s.db, 'c', 'l', { since: 40 }), 1, 'somebody who wrote while it was taught was there');
});

test('a task with no Check keeps its newest answers, and has no score', async () => {
  const s = lesson({ w: [{ ...write, afterCheck: 'none', content: body(gap('a'), { type: 'writing', attrs: { id: 'w' } }) }, { ...writeKey, a: gapsKey.a }] });
  s.say('mia', 'w', { w: 'We went' }); await takeIn(s.db, 'c', 'l', { now: 100 });
  s.of('mia', 'w').responses = { w: 'We went to the sea.' };
  const seen = asHandedIn(s.of('mia', 'w'));
  assert.deepEqual([s.of('mia', 'w').handedIn, seen.checked, seen.score, seen.responses.w, seen.toMark], [undefined, true, undefined, 'We went to the sea.', ['w']]);
});

test('a learner’s page sends their last words, and only theirs, once the lesson is over', async () => {
  const s = lesson(), send = (uid) => takeInMine(s.db, { uid }, { classId: 'c', itemId: 'l' }, 300);
  s.say('mia', 't', { a: 'went' }); s.say('leo', 't', { a: 'went' });
  s.docs['classes/c/live/state'].teaching = true;
  assert.deepEqual(await send('mia'), { taken: 0 }, 'not while it is being taught');
  s.docs['classes/c/live/state'].teaching = false;
  assert.deepEqual(await send('mia'), { taken: 1 });
  assert.equal(s.of('leo').takenIn, undefined);
  delete s.docs['classes/c/attendance/l_leo'];
  assert.deepEqual(await send('leo'), { taken: 0 }, 'nobody who wasn’t in the lesson');
  await assert.rejects(send('stranger'), /access/);
  await assert.rejects(takeInMine(s.db, null, {}), /Sign in/);
  await assert.rejects(takeInMine(s.db, { uid: 'mia', token: { proxyBy: 't' } }, { classId: 'c', itemId: 'l' }), /access/);
  s.docs['classes/c/items/l'].locked = true;
  await assert.rejects(send('mia'), /access/);
});
