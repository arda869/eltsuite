// A teacher who is a learner in someone else's class: joining, opening and leaving, against the real rules with
// disposable Firestore and sign-in emulators.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, collection, collectionGroup, getDocs, updateDoc } from 'firebase/firestore';
import { learningClassService, MOST } from '../functions/learning/learning-core.js';
import { classChatFor, classChatLearner, openClassChatsFor } from '../functions/messaging/class-chat.js';
import { resolveLearner } from '../functions/learning/join.js';
import { moveLearnerTo } from '../functions/learners/change.js';
import { deleteLearnerIdentityForClass } from '../functions/learners/delete.js';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw Error('Disposable Firestore and Auth emulators are required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore } = need('firebase-admin/firestore');
const { getAuth } = need('firebase-admin/auth');
const projectId = 'demo-learning-class';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId }, 'learning-class'), db = getFirestore(app), auth = getAuth(app);
const DOMAIN = '@learners.lesson-lit.firebaseapp.com', at = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:`;
const post = async (what, body) => { const r = await fetch(`${at}${what}?key=demo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, returnSecureToken: true }) }); const d = await r.json(); if (!r.ok) throw Error(d.error.message); return d; };
/** What the browser does: the ordinary sign-in as the learner. */
const signIn = async (id, code, pin) => (await post('signInWithPassword', { email: `l_${id}${DOMAIN}`, password: `${code}#${pin}` })).idToken;
const put = (path, data) => db.doc(path).set(data), read = async path => (await db.doc(path).get()).data();
const me = { uid: 'arda', token: { email: 'arda@example.com' } }, other = { uid: 'elif', token: {} }, stranger = { uid: 'max', token: {} };
const ask = (action, data = {}, who = me, now) => learningClassService(db, auth, who, { action, ...data }, now);
const says = (code, reason) => e => { assert.equal(e.code, code, e.message); if (reason) assert.equal(e.details?.reason, reason); return true; };
const inClass = async (c, code, id, uid, displayName, pin) => {
  await auth.createUser({ uid, email: `l_${id}${DOMAIN}`, password: `${code}#${pin}` });
  await put(`classes/${c}/learners/${id}`, { displayName, authUid: uid }); await put(`classes/${c}/secrets/${id}`, { pin }); await put(`classes/${c}/members/${uid}`, { learnerId: id, displayName });
  await put(`users/${uid}`, { role: 'learner', classId: c, learnerId: id, displayName });
};
const later = () => new Promise(r => setTimeout(r, 1100)); // sign-in changes are kept to the second

try {
  await env.clearFirestore();
  for (const [uid, displayName] of [['arda', 'Arda'], ['elif', 'Elif Demir'], ['max', 'Max'], ['helper', 'Jo']]) await put(`users/${uid}`, { role: 'teacher', displayName });
  await put('classes/tr', { name: 'Turkish for beginners', level: 'A1', themeColor: 'teal', cover: 'preset:waves', teacherId: 'elif', status: 'active', classCode: 'KTR-482', learnerCount: 2, coTeachers: { helper: { role: 'viewer' } }, teacherIds: ['helper'] });
  await put('classes/tr2', { name: 'Turkish, next', level: 'A2', themeColor: 'plum', teacherId: 'elif', status: 'active', classCode: 'KTS-482', learnerCount: 0 });
  await put('classCodes/KTR-482', { classId: 'tr', teacherId: 'elif', roster: [{ id: 'L1', name: 'Arda' }, { id: 'L2', name: 'Mia Chan' }] }); await put('classCodes/KTS-482', { classId: 'tr2', teacherId: 'elif', roster: [] });
  await inClass('tr', 'KTR-482', 'L1', 'u1', 'Arda', '7214'); await inClass('tr', 'KTR-482', 'L2', 'u2', 'Mia Chan', '1234');
  await put('classes/tr/topics/open', { name: 'Unit 1', order: 1, hidden: false }); await put('classes/tr/topics/shut', { name: 'Unit 2', order: 2, hidden: true });
  const work = id => ({ of: id, n: 1, units: [{ t: ['t1'] }] });
  await put('classes/tr/items/market', { title: 'At the market', type: 'lesson', order: 1, hidden: false, locked: false, topicId: 'open', due: 9e12, taskCount: 1, work: work('market') });
  await put('classes/tr/items/secret', { title: 'A surprise', type: 'lesson', order: 2, hidden: true, locked: false, topicId: null });
  await put('classes/tr/items/later', { title: 'Next month', type: 'lesson', order: 3, hidden: false, locked: false, topicId: 'shut' });
  await put('sessions/s1', { owner: 'elif', ownerName: 'Elif Demir', kind: 'class', classId: 'tr', title: 'Turkish', itemId: 'secret', start: 5, mins: 60, online: true, notes: 'Bring the cards', gcal: { elif: { id: 'g' } }, guests: [{ email: 'a@example.com' }] });

  // Joining: the proof is a sign-in as the learner, made just now with their PIN.
  await assert.rejects(signIn('L1', 'KTR-482', '0000'), /INVALID/);
  const proof = await signIn('L1', 'KTR-482', '7214');
  for (const bad of [undefined, 'nonsense', proof.slice(0, -4)]) await assert.rejects(ask('join', bad ? { proof: bad } : {}), says('permission-denied'), String(bad).slice(0, 9)).catch(e => { if (bad !== proof.slice(0, -4)) throw e; }); // the emulator doesn't sign its tokens
  await assert.rejects(ask('join', { proof }, me, Date.now() + 301_000), says('permission-denied')); // an old sign-in is no proof
  const pass0 = await auth.createCustomToken('u1'), byPass = (await post('signInWithCustomToken', { token: pass0 })).idToken;
  await assert.rejects(ask('join', { proof: byPass }), says('permission-denied')); // nor is one without the PIN
  await auth.createUser({ uid: 'plain', email: 'plain@example.com', password: 'something1' });
  await assert.rejects(ask('join', { proof: (await post('signInWithPassword', { email: 'plain@example.com', password: 'something1' })).idToken }), says('permission-denied'));
  assert.equal((await db.collection('users/arda/learning').get()).size, 0);

  // Who may ask: a teacher in their own account.
  for (const who of [null, { uid: 'u1', token: { email: `l_L1${DOMAIN}` } }, { uid: 'u2', token: {} }, { uid: 'arda', token: { proxyBy: 'x' } }, { uid: 'arda', token: { learningFor: 'x' } }, { uid: 'nobody', token: {} }])
    for (const action of ['join', 'open', 'list', 'leave']) await assert.rejects(ask(action, { proof, classId: 'tr' }, who), says(who ? 'permission-denied' : 'unauthenticated'));
  await put('accounts/arda', { suspended: true }); await assert.rejects(ask('join', { proof }), says('permission-denied')); await db.doc('accounts/arda').delete();
  // Not into a class they teach, share or look at.
  for (const uid of ['elif', 'helper']) await assert.rejects(ask('join', { proof }, { uid, token: {} }), says('failed-precondition', 'own'));

  const before = JSON.stringify([await read('classes/tr'), await read('classes/tr/learners/L1'), await read('classes/tr/members/u1'), await read('users/u1'), await read('classCodes/KTR-482')]);
  const joined = await ask('join', { proof });
  assert.deepEqual([joined.classId, joined.name, joined.themeColor, joined.teacherName, joined.already], ['tr', 'Turkish for beginners', 'teal', 'Elif Demir', false]);
  const link = await read('users/arda/learning/tr');
  assert.deepEqual(Object.keys(link).sort(), ['classCode', 'cover', 'joinedAt', 'learnerId', 'learnerUid', 'level', 'name', 'stamp', 'teacherName', 'themeColor']);
  assert.ok(!JSON.stringify(link).includes('7214'), 'the PIN is not kept');
  // The class and the learner are untouched: nothing in them says whose account this is.
  assert.equal(JSON.stringify([await read('classes/tr'), await read('classes/tr/learners/L1'), await read('classes/tr/members/u1'), await read('users/u1'), await read('classCodes/KTR-482')]), before);
  assert.equal((await ask('join', { proof: await signIn('L1', 'KTR-482', '7214') })).already, true); assert.equal((await read('users/arda/learning/tr')).joinedAt, link.joinedAt);

  // The rules: only that person reads the link, and no browser writes one.
  const as = (uid, token = {}) => env.authenticatedContext(uid, { email: `${uid}@example.com`, ...token }).firestore();
  await assertSucceeds(getDoc(doc(as('arda'), 'users/arda/learning/tr'))); await assertSucceeds(getDocs(collection(as('arda'), 'users/arda/learning')));
  for (const [uid, token] of [['max', {}], ['elif', {}], ['u1', { email: `l_L1${DOMAIN}` }], ['u2', { email: `l_L2${DOMAIN}` }]]) {
    await assertFails(getDoc(doc(as(uid, token), 'users/arda/learning/tr'))); await assertFails(getDocs(collection(as(uid, token), 'users/arda/learning'))); await assertFails(getDocs(collectionGroup(as(uid, token), 'learning')));
  }
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/arda/learning/tr')));
  for (const run of [() => setDoc(doc(as('max'), 'users/max/learning/tr'), link), () => updateDoc(doc(as('arda'), 'users/arda/learning/tr'), { stamp: 'x' }), () => setDoc(doc(as('arda'), 'users/arda/learning/tr2'), link), () => deleteDoc(doc(as('arda'), 'users/arda/learning/tr'))]) await assertFails(run());
  // And the teacher's own account has no more rights in the class than before.
  await assertFails(getDoc(doc(as('arda'), 'classes/tr'))); await assertFails(getDoc(doc(as('arda'), 'classes/tr/items/market')));

  // Opening: a pass for this learner, for the person with the link only. It says who opened the class.
  const { pass } = await ask('open', { classId: 'tr' }), opened = await auth.verifyIdToken((await post('signInWithCustomToken', { token: pass })).idToken);
  assert.deepEqual([opened.uid, opened.learningFor, opened.proxyBy], ['u1', 'arda', undefined]);
  await assert.rejects(ask('open', { classId: 'tr' }, stranger), says('not-found', 'none')); await assert.rejects(ask('open', { classId: 'tr' }, other), says('not-found', 'none'));
  for (const classId of ['tr2', '', 'a/b', null]) await assert.rejects(ask('open', { classId }), e => ['not-found', 'invalid-argument'].includes(e.code));
  const unsigned = { getUser: uid => auth.getUser(uid), createCustomToken: async () => { throw Error('no permission'); } }, log = console.error; console.error = () => {};
  await assert.rejects(learningClassService(db, unsigned, me, { action: 'open', classId: 'tr' }), says('failed-precondition', 'pass')); console.error = log;

  // The list: what a learner in the class sees, and nothing more.
  const one = async () => (await ask('list')).classes.find(c => c.classId === 'tr');
  let list = await one();
  assert.deepEqual([list.state, list.items.map(i => i.id), list.items[0].todo], ['ok', ['market'], true]);
  assert.ok(!/surprise|Next month|Bring|gcal|example\.com|secret/.test(JSON.stringify(list)), JSON.stringify(list));
  // A test set for other learners only isn't on it, until this learner is one of them.
  const forThem = (only) => put('classes/tr/items/others', { title: 'Extra test', type: 'exam', hidden: false, locked: false, topicId: null, order: 9, due: Date.now() + 864e5, taskCount: 1, work: { of: 'others', n: 1, units: [{ t: ['x'], to: only }], only } });
  await forThem(['L2']); assert.deepEqual((await one()).items.map(i => i.id), ['market']);
  await forThem(['L1', 'L2']); assert.deepEqual((await one()).items.map(i => i.id).sort(), ['market', 'others']); await db.doc('classes/tr/items/others').delete();
  await put('classes/tr/answers/t1_u1', { taskId: 't1', itemId: 'market', learnerId: 'L1', learnerUid: 'u1', checked: true, responses: { q: 'a' } });
  list = await one(); assert.equal(list.items[0].todo, false); assert.ok(!('answers' in list));
  await db.doc('classes/tr').update({ name: 'Turkish A1', themeColor: 'plum' }); await one(); assert.deepEqual([(await read('users/arda/learning/tr')).name, (await read('users/arda/learning/tr')).themeColor], ['Turkish A1', 'plum']);
  assert.deepEqual(await ask('list', {}, stranger), { classes: [] });

  // A new PIN closes the link until it is typed. Then the same link works again.
  await later(); await auth.updateUser('u1', { password: 'KTR-482#5555' });
  await assert.rejects(ask('open', { classId: 'tr' }), says('failed-precondition', 'pin')); assert.equal((await one()).state, 'pin'); assert.deepEqual((await one()).items, []);
  await assert.rejects(ask('join', { proof }), says('permission-denied')); // the sign-in from before
  await ask('join', { proof: await signIn('L1', 'KTR-482', '5555') }); assert.ok((await ask('open', { classId: 'tr' })).pass);

  // An archived class stays open to its learners, as it does for the others in it. A deleted one doesn't.
  await db.doc('classes/tr').update({ status: 'archived' }); assert.ok((await ask('open', { classId: 'tr' })).pass);
  await db.doc('classes/tr').update({ status: 'deleted' }); await assert.rejects(ask('open', { classId: 'tr' }), says('failed-precondition', 'gone')); assert.deepEqual(await one(), { classId: 'tr', state: 'gone', sessions: [], items: [] });
  await assert.rejects(ask('join', { proof: await signIn('L1', 'KTR-482', '5555') }), says('not-found'));
  await db.doc('classes/tr').update({ status: 'active' });

  // In the class chat they are its learner, by the learner's own account. Their teacher's account is never in it.
  const chatId = await classChatFor(db, 'tr', { make: true }), chat = () => read(`chats/${chatId}`);
  assert.deepEqual([(await chat()).members.sort(), (await chat()).roles], [['L1', 'L2', 'elif'], { elif: 'teacher', L1: 'learner', L2: 'learner' }]);
  assert.deepEqual((await openClassChatsFor(db, me, { classIds: ['tr'] })).chats, {}); assert.deepEqual((await openClassChatsFor(db, { uid: 'u1', token: { learningFor: 'arda' } }, { classIds: ['tr'] })).chats, { tr: chatId });
  assert.ok(!(await chat()).members.includes('arda') && !JSON.stringify(await chat()).includes('arda'));
  const own = env.authenticatedContext('arda', { email: 'arda@example.com' }).firestore(), asLearner = env.authenticatedContext('u1', { email: `l_L1${DOMAIN}`, learningFor: 'arda' }).firestore();
  await assertFails(getDoc(doc(own, `chats/${chatId}`))); await assertSucceeds(getDoc(doc(asLearner, `chats/${chatId}`)));
  const said = (role) => ({ by: 'L1', name: 'Arda', role, at: Date.now(), text: 'Merhaba', content: { type: 'doc', content: [] }, blocks: 0, mentions: [] });
  await assertFails(setDoc(doc(asLearner, `chats/${chatId}/msgs/as-teacher`), said('teacher'))); await assertSucceeds(setDoc(doc(asLearner, `chats/${chatId}/msgs/hello`), said('learner')));
  // Taking it off the page removes the link and nothing else.
  await ask('leave', { classId: 'tr' }, stranger); assert.ok(await read('users/arda/learning/tr'));
  await ask('leave', { classId: 'tr' }); assert.equal(await read('users/arda/learning/tr'), undefined);
  assert.ok(await read('classes/tr/learners/L1') && await read('classes/tr/answers/t1_u1') && await read('users/u1') && await auth.getUser('u1'));
  await assert.rejects(ask('open', { classId: 'tr' }), says('not-found', 'none'));

  // Moved to another class: the old link closes, and the new code and PIN make a new one.
  await ask('join', { proof: await signIn('L1', 'KTR-482', '5555') }); await later();
  const { pin } = await moveLearnerTo(db, auth, other, { classId: 'tr', learnerId: 'L1', toClassId: 'tr2' });
  await assert.rejects(ask('open', { classId: 'tr' }), says('failed-precondition', 'gone'));
  assert.equal((await ask('join', { proof: await signIn('L1', 'KTS-482', pin) })).classId, 'tr2'); assert.ok((await ask('open', { classId: 'tr2' })).pass);
  await classChatLearner(db, 'tr', 'L1'); assert.ok(!(await chat()).members.includes('L1'), 'they left the class, and its chat with it'); await assertFails(getDoc(doc(asLearner, `chats/${chatId}`)));
  // Removed by their teacher.
  await deleteLearnerIdentityForClass(db, auth, other, { classId: 'tr2', learnerId: 'L1' });
  await assert.rejects(ask('open', { classId: 'tr2' }), says('failed-precondition', 'gone'));

  // No more than a page can hold.
  for (let i = 0; i < MOST; i++) await put(`users/max/learning/c${i}`, { learnerId: 'x', learnerUid: 'gone' });
  await assert.rejects(ask('join', { proof: await signIn('L2', 'KTR-482', '1234') }, stranger), says('resource-exhausted', 'many'));
  // Guessing names for a code is counted, as it is for learners.
  const look = () => resolveLearner(db, { code: 'KTR-482', name: 'Mia Chan', address: '1.2.3.4' });
  for (let i = 0; i < 5; i++) assert.equal((await look()).learnerId, 'L2');
  await assert.rejects(look(), says('resource-exhausted'));
  await assert.rejects(ask('else'), says('invalid-argument'));
  console.log('Teachers who are learners: joining, opening, leaving and the rules passed.');
} finally { await env.cleanup(); await deleteApp(app); }
