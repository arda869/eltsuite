// Find a time together (4.21) through the real activity service and the real Firestore rules,
// against the disposable emulator. The role comes from the signed-in learner's class pair; each
// learner's device can read only its own view, and that view never holds the partner's week.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc } from 'firebase/firestore';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8097') throw Error('Use the disposable communicative emulator on port 8097.');
const require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
const { runCommunicativeActivity: run } = await import('../functions/communicative/service.js');
const { assessTaskForLearner } = await import('../functions/learning/assessment.js');
const projectId = 'demo-calendar-pair';
const env = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8097, rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId }, 'calendar-pair'), db = getFirestore(app);
const as = uid => ({ uid, token: {} }), client = uid => env.authenticatedContext(uid, { email: `${uid}@learners.lesson-lit.firebaseapp.com` }).firestore();
const A = ['0@14:00', '0@17:00', '1@15:00', '2@16:00', '3@14:00', '3@17:00', '4@15:00'];
const B = ['0@15:00', '1@14:00', '1@17:00', '2@14:00', '2@16:00', '3@15:00', '4@16:00'];
const onlyA = A.filter(x => !B.includes(x)), onlyB = B.filter(x => !A.includes(x));
const root = db.doc('classes/pairs'), task = root.collection('items').doc('lesson').collection('tasks').doc('task');
const base = { classId: 'pairs', itemId: 'lesson', taskId: 'task', activityId: 'cal-cal1', op: 'calendarPair' };
const runPath = 'classes/pairs/activities/task_cal-cal1';
const view = async uid => (await db.doc(`${runPath}/views/${uid}`).get()).data();
let checks = 0; const check = label => { checks++; console.log('PASS', label); };
const rejects = async (p, re) => { await assert.rejects(p, e => re.test(String(e.message))); };

try {
  await env.clearFirestore();
  await root.set({ teacherId: 'teacher', coTeachers: {} });
  await root.collection('items').doc('lesson').set({ type: 'lesson', hidden: false, locked: false });
  const grid = { id: 'cal1', title: 'Find a time together', view: 'week', start: '', days: 5, weekday: 0, from: 14, to: 18, step: 60, mode: 'slots', shared: false, review: false, slots: [], expect: [] };
  await task.set({ kind: 'task', hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'calendar', attrs: { ...grid, pair: {} } }] } });
  await task.collection('private').doc('key').set({ cal1: { kind: 'calendar', slots: {}, expect: [], review: false, pair: true } });
  await task.collection('private').doc('activities').set({ nodes: { 'cal-cal1': { type: 'calendarPair', attrs: { id: 'cal1', free: { A, B } } } } });
  for (const [uid, name] of [['ana', 'Ana'], ['ben', 'Ben'], ['cara', 'Cara']]) {
    await root.collection('members').doc(uid).set({ learnerId: 'l' + uid });
    await root.collection('learners').doc('l' + uid).set({ authUid: uid, displayName: name });
  }
  await root.collection('groupSets').doc('pairs').set({ name: 'Pairs', groups: [{ id: 'p1', name: 'Pair 1', members: ['lana', 'lben'] }, { id: 'p2', name: 'Pair 2', members: ['lcara'] }] });

  // Before the teacher chooses pairs, nobody sees a card.
  await run(db, as('ana'), base);
  assert.deepEqual(await view('ana'), { pending: true, message: 'Your teacher will put you with a partner.' });
  check('No pairs yet: Ana waits and sees no week');
  await root.collection('live').doc('state').set({ groupSetId: 'pairs' });

  const answer = await run(db, as('ana'), { ...base, role: 'B' }); // a role in the request is ignored
  const ana = await view('ana'), ben = await view('ben');
  // The answer to the call carries the caller's own view and nothing of the partner's week.
  assert.deepEqual(answer.view, ana);
  for (const slot of onlyB) assert.ok(!JSON.stringify(answer).includes(slot), `the answer to Ana must not hold Ben’s free time ${slot}`);
  assert.equal(ana.calendarPair.role, 'A'); assert.deepEqual(ana.calendarPair.free, A); assert.equal(ana.calendarPair.partner, 'Ben');
  assert.equal(ben.calendarPair.role, 'B'); assert.deepEqual(ben.calendarPair.free, B);
  for (const slot of onlyB) assert.ok(!JSON.stringify(ana).includes(slot), `Ana’s view must not hold Ben’s free time ${slot}`);
  for (const slot of onlyA) assert.ok(!JSON.stringify(ben).includes(slot), `Ben’s view must not hold Ana’s free time ${slot}`);
  check('The role comes from the class pair; each view, and the answer to the call, holds only that learner’s week');

  assert.deepEqual((await run(db, as('cara'), base)).view, await view('cara'));
  assert.equal((await view('cara')).pending, true); assert.equal((await view('cara')).calendarPair, undefined);
  check('A learner without a partner waits and sees no week');
  await rejects(run(db, as('stranger'), base), /not available/);
  check('Someone outside the class is refused');

  // Ana suggests Monday at 2 pm; Ben is busy, and suggests Wednesday at 4 pm.
  await run(db, as('ana'), { ...base, action: 'offer', revision: 0, slot: '0@14:00' });
  await rejects(run(db, as('ana'), { ...base, action: 'offer', revision: 1, slot: '0@15:00' }), /Choose a time when you’re free\./);
  await rejects(run(db, as('ben'), { ...base, action: 'confirm', revision: 1, slot: '0@14:00' }), /You’re busy then/);
  await run(db, as('ben'), { ...base, action: 'offer', revision: 1, slot: '2@16:00' });
  await rejects(run(db, as('ana'), { ...base, action: 'confirm', revision: 1, slot: '0@14:00' }), /The suggested time has changed\. Check the new time\./);
  check('Suggestions use only the suggester’s free time; a busy or stale confirmation is refused');
  await Promise.allSettled([run(db, as('ana'), { ...base, action: 'confirm', revision: 2, slot: '2@16:00' }), run(db, as('ana'), { ...base, action: 'confirm', revision: 2, slot: '2@16:00' })]);
  assert.deepEqual((await view('ana')).calendarPair.confirmed, ['A']); assert.equal((await view('ana')).calendarPair.done, false);
  check('A repeated confirmation counts once, and one confirmation does not finish the pair');
  await run(db, as('ben'), { ...base, action: 'confirm', revision: 2, slot: '2@16:00' });
  for (const uid of ['ana', 'ben']) { const v = (await view(uid)).calendarPair; assert.deepEqual([v.done, v.agreed], [true, '2@16:00']); }
  await rejects(run(db, as('ana'), { ...base, action: 'offer', revision: 2, slot: '0@14:00' }), /already agreed/);
  check('Both confirm the same free time: the pair is done and a late suggestion is refused');

  // Through the rules: own view only; no room, no source weeks; the key after checking holds no week.
  const anaDb = client('ana'), benDb = client('ben'), caraDb = client('cara');
  await assertSucceeds(getDoc(doc(anaDb, `${runPath}/views/ana`)));
  await assertFails(getDoc(doc(anaDb, `${runPath}/views/ben`)));
  await assertFails(getDocs(collection(benDb, `${runPath}/views`)));
  await assertFails(getDocs(collection(anaDb, `${runPath}/rooms`)));
  await assertFails(getDoc(doc(anaDb, 'classes/pairs/items/lesson/tasks/task/private/activities')));
  await assertFails(getDoc(doc(caraDb, `${runPath}/views/ana`)));
  check('Rules: a learner reads only their own view, never the pair record or the two weeks');

  // Scoring comes from the recorded agreement: Ana's honest answer scores, Cara's forged one doesn't.
  await assertSucceeds(setDoc(doc(anaDb, 'classes/pairs/answers/task_ana'), { learnerUid: 'ana', learnerId: 'lana', itemId: 'lesson', taskId: 'task', responses: { cal1: { cal: { s: {}, e: [], a: '2@16:00' } } }, checked: false }));
  await assertSucceeds(setDoc(doc(caraDb, 'classes/pairs/answers/task_cara'), { learnerUid: 'cara', learnerId: 'lcara', itemId: 'lesson', taskId: 'task', responses: { cal1: { cal: { s: {}, e: [], a: '2@16:00' } } }, checked: false }));
  const result = await assessTaskForLearner(db, as('ana'), { classId: 'pairs', itemId: 'lesson', taskId: 'task' });
  await assessTaskForLearner(db, as('cara'), { classId: 'pairs', itemId: 'lesson', taskId: 'task' });
  assert.deepEqual([(await root.collection('answers').doc('task_ana').get()).get('score'), (await root.collection('answers').doc('task_ana').get()).get('total')], [1, 1]);
  assert.equal((await root.collection('answers').doc('task_cara').get()).get('score'), 0);
  const key = (await getDoc(doc(anaDb, 'classes/pairs/items/lesson/tasks/task/private/key'))).data();
  for (const slot of [...onlyA, ...onlyB]) { assert.ok(!JSON.stringify(key).includes(slot)); assert.ok(!JSON.stringify(result).includes(slot)); }
  check('Scored from the server’s record; the key a learner reads after checking holds neither week');

  // New pairs start a new agreement: swap the roles and Ben now has Learner A’s week.
  await root.collection('groupSets').doc('pairs').set({ name: 'Pairs', groups: [{ id: 'p1', name: 'Pair 1', members: ['lben', 'lana'] }] });
  await run(db, as('ben'), base);
  const swapped = (await view('ben')).calendarPair;
  assert.deepEqual([swapped.role, swapped.done, swapped.revision, swapped.offer], ['A', false, 0, null]); assert.deepEqual(swapped.free, A);
  assert.deepEqual((await view('ana')).calendarPair.free, B);
  check('A new assignment starts a new agreement with the new roles');

  // The pair record is not a live activity room: the other activity commands are refused with a message,
  // never run against it (a learner's command, or the teacher's reveal, start or share).
  await rejects(run(db, as('ana'), { ...base, op: 'command', roomId: 'pairs_p1', command: { type: 'answer' }, expectedSeq: 0 }), /Find a time together/);
  for (const op of ['allRooms', 'prepare', 'spotlight', 'join']) await rejects(run(db, as('teacher'), { ...base, op, command: { type: 'reveal' }, revisions: {}, roomId: 'pairs_p1', learnerUid: 'ana', replace: true }), /Find a time together/);
  assert.equal((await view('ana')).calendarPair.role, 'B');
  check('Other activity commands are refused for a Find a time together calendar, and the views stay as they were');

  // A teacher who switches the question to another way to answer keeps both weeks, set aside.
  await task.collection('private').doc('activities').set({ nodes: { 'cal-cal1': { type: 'calendarPair', attrs: { id: 'cal1', free: { A, B }, off: true } } } });
  await rejects(run(db, as('ben'), base), /Save the lesson/);
  check('Weeks set aside by the teacher open for nobody');
  console.log(`${checks} Find a time together checks passed`);
} finally { await env.cleanup(); await deleteApp(app); }
