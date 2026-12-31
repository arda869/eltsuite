// Changing a learner's name and moving them to another class, against the real rules and a disposable Firestore.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';
import { followName, moveLearnerTo, renameLearnerIn } from '../functions/learners/change.js';
import { deleteLearnerIdentityForClass } from '../functions/learners/delete.js';
import { learnerDiscussionTimelineFor } from '../functions/learning/discussion-timeline.js';
import { learnerNamed } from '../functions/learning/learner-name.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore, Timestamp } = need('firebase-admin/firestore');
const projectId = 'demo-learner-move';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId }, 'learner-move');
const db = getFirestore(app);
const put = (path, data) => db.doc(path).set(data), read = async path => (await db.doc(path).get()).data();
const teacher = { uid: 'teacher', token: {} }, T0 = Date.now();
let sets = [], breaks = null;
const identities = { updateUser: async (uid, patch) => { if (breaks) throw breaks; sets.push([uid, patch.password]); }, deleteUser: async () => {} };
const move = (data, auth = teacher, on = db) => moveLearnerTo(on, identities, auth, { classId: 'a', learnerId: 'L1', toClassId: 'b', ...data }, T0);
const rename = (name, auth = teacher, more = {}) => renameLearnerIn(db, auth, { classId: 'a', learnerId: 'L1', name, ...more });
const says = (code, words) => e => { assert.equal(e.code, code, e.message); if (words) assert.match(e.message, words); return true; };
const reset = async () => {
  await env.clearFirestore(); sets = []; breaks = null;
  await put('users/teacher', { role: 'teacher' }); await put('users/helper', { role: 'teacher' }); await put('users/looker', { role: 'teacher' }); await put('users/stranger', { role: 'teacher' });
  await put('classes/a', { name: 'A2 Evening', teacherId: 'teacher', status: 'active', classCode: 'AAA-111', learnerCount: 2, coTeachers: { helper: { role: 'co' }, looker: { role: 'viewer' } } });
  await put('classes/b', { name: 'B1 Evening', teacherId: 'teacher', status: 'active', classCode: 'BBB-222', learnerCount: 1, langs: ['Thai'] });
  await put('classCodes/AAA-111', { classId: 'a', teacherId: 'teacher', roster: [{ id: 'L1', name: 'Leo Wong' }, { id: 'L2', name: 'Mia Chan' }] });
  await put('classCodes/BBB-222', { classId: 'b', teacherId: 'teacher', roster: [{ id: 'L3', name: 'Ana Silva' }] });
  for (const [c, id, uid, displayName] of [['a', 'L1', 'u1', 'Leo Wong'], ['a', 'L2', 'u2', 'Mia Chan'], ['b', 'L3', 'u3', 'Ana Silva']]) {
    await put(`classes/${c}/learners/${id}`, { displayName, authUid: uid, ...(id === 'L1' ? { langs: ['Cantonese'] } : {}) });
    await put(`classes/${c}/secrets/${id}`, { pin: '1234' });
    await put(`classes/${c}/members/${uid}`, { learnerId: id, displayName });
    await put(`users/${uid}`, { role: 'learner', classId: c, learnerId: id, displayName });
  }
  await put('classes/a/answers/x', { learnerUid: 'u1', learnerId: 'L1', itemId: 'i1', taskId: 't1' });
};
const whole = async () => { const out = {}; for (const p of ['classes/a', 'classes/b', 'classCodes/AAA-111', 'classCodes/BBB-222', 'users/u1', 'classes/a/learners/L1', 'classes/b/learners/L1', 'classes/a/secrets/L1', 'classes/b/secrets/L1']) out[p] = (await read(p)) ?? null; return out; };
const refused = async (run, check) => { const before = await whole(); await assert.rejects(run, check); assert.deepEqual(await whole(), before); };
try {
  // How a kept name was written is kept.
  assert.deepEqual(['Leo Wong', 'Leo', 'Leo W.', '', 'Someone'].map(n => followName(n, 'Leo Wong', 'Leon Wang')), ['Leon Wang', 'Leon', 'Leon W.', '', 'Someone']);

  // A new name.
  await reset();
  await put('classes/a/attendance/i1_u1', { uid: 'u1', name: 'Leo Wong' });
  await put('classes/a/recaps/r1', { uid: 'u1', name: 'Leo Wong', token: 'parent' }); await put('recapShares/parent', { name: 'Leo Wong', classId: 'a' });
  await put('classes/a/examRuns/i_i1_u1', { uid: 'u1', name: 'Leo Wong', scope: 'i_i1', submittedMs: 5 });
  await put('classes/a/boards/t1_b/posts/p1', { byUid: 'u1', byName: 'Leo W.' }); await put('classes/a/boards/t1_b/posts/p2', { byUid: 'u1', byName: '' }); await put('classes/a/boards/t1_b/posts/p3', { byUid: 'u2', byName: 'Leo W.' });
  await put('classes/a/threads/d1', { by: 'u1', byName: 'Leo Wong', learnerId: 'L1', title: 'Films', at: 4 }); await put('classes/a/threads/d2/posts/p', { by: 'u1', byName: 'Leo Wong', learnerId: 'L1' });
  await put('classes/a/annotations/n1', { learnerUid: 'u1', replies: [{ by: 'teacher', name: 'Arda', text: 'Good' }, { by: 'u1', name: 'Leo Wong', text: 'Thanks' }] });
  await put('chats/c1', { kind: 'dm', members: ['teacher', 'L1'], names: { teacher: 'Arda', L1: 'Leo Wong' }, last: { by: 'L1', name: 'Leo Wong' } });
  await put('sharedDocs/f1', { owner: 'teacher', memberIds: ['u1'], members: { u1: { role: 'edit', name: 'Leo Wong', kind: 'learner' } } });
  assert.deepEqual(await rename('  Leon   Wang '), { name: 'Leon Wang' });
  for (const [path, at] of [['classes/a/learners/L1', 'displayName'], ['classes/a/members/u1', 'displayName'], ['users/u1', 'displayName'], ['classes/a/attendance/i1_u1', 'name'], ['classes/a/recaps/r1', 'name'], ['recapShares/parent', 'name'], ['classes/a/examRuns/i_i1_u1', 'name'], ['classes/a/threads/d1', 'byName'], ['classes/a/threads/d2/posts/p', 'byName']])
    assert.equal((await read(path))[at], 'Leon Wang', path);
  assert.deepEqual([(await read('classes/a/boards/t1_b/posts/p1')).byName, (await read('classes/a/boards/t1_b/posts/p2')).byName, (await read('classes/a/boards/t1_b/posts/p3')).byName], ['Leon W.', '', 'Leo W.']);
  assert.deepEqual((await read('classes/a/annotations/n1')).replies.map(r => r.name), ['Arda', 'Leon Wang']);
  const chat = await read('chats/c1'); assert.deepEqual([chat.names.L1, chat.names.teacher, chat.last.name], ['Leon Wang', 'Arda', 'Leon Wang']);
  assert.equal((await read('sharedDocs/f1')).members.u1.name, 'Leon Wang');
  const roster = (await read('classCodes/AAA-111')).roster;
  assert.equal(learnerNamed(roster, 'leon wang').id, 'L1'); assert.equal(learnerNamed(roster, 'Leo Wong'), null);
  assert.deepEqual([(await read('classes/a/secrets/L1')).pin, sets.length], ['1234', 0]);
  await refused(() => rename('mia  CHAN'), says('already-exists', /surname initial/));
  await refused(() => rename('  '), says('invalid-argument'));
  await refused(() => rename('x'.repeat(101)), says('invalid-argument'));
  await rename('Leon wang'); assert.equal((await read('users/u1')).displayName, 'Leon wang'); // their own name isn't “already there”
  assert.equal((await rename('Leo Wong', { uid: 'helper', token: {} })).name, 'Leo Wong');
  for (const auth of [{ uid: 'looker', token: {} }, { uid: 'stranger', token: {} }, { uid: 'u1', token: {} }]) await refused(() => rename('New', auth), says('permission-denied'));
  await refused(() => rename('New', { uid: 'teacher', token: { proxyBy: 'x' } }), says('permission-denied')); await refused(() => rename('New', null), says('unauthenticated'));
  await put('accounts/teacher', { suspended: true }); await refused(() => rename('New'), says('permission-denied', /suspended/)); await refused(() => move(), says('permission-denied', /suspended/));

  // A move.
  await reset();
  await put('users/u1', { ...(await read('users/u1')), avatar: 'fox' }); await put('classes/a/avatars/fox', { uid: 'u1', name: 'Leo Wong', learnerId: 'L1' });
  await put('chats/g', { kind: 'group', classId: 'a', members: ['teacher', 'L1', 'L2'], names: { L1: 'Leo Wong' } }); await put('chats/d', { kind: 'dm', classId: 'a', members: ['teacher', 'L1'], names: {} });
  await put('classes/a/threads/d1', { by: 'u1', byName: 'Leo Wong', learnerId: 'L1', title: 'Films', at: 4 });
  await put('classes/a/support/L1', { size: 'XL', script: true }); await put('classes/a/support/L2', { size: 'L' });
  const done = await move();
  // What helps them goes with them, and nobody else's does.
  assert.deepEqual(await read('classes/b/support/L1'), { size: 'XL', script: true }); assert.equal(await read('classes/a/support/L1'), undefined); assert.deepEqual(await read('classes/a/support/L2'), { size: 'L' });
  assert.equal(done.name, 'Leo Wong'); assert.match(done.pin, /^[1-9]\d{3}$/); assert.deepEqual(Object.keys(done), ['name', 'pin']);
  assert.deepEqual(sets, [['u1', `BBB-222#${done.pin}`]]);
  for (const p of ['learners/L1', 'secrets/L1', 'members/u1']) { assert.equal(await read(`classes/a/${p}`), undefined); assert.ok(await read(`classes/b/${p}`), p); }
  assert.deepEqual([(await read('classes/a')).learnerCount, (await read('classes/b')).learnerCount, (await read('classes/b')).langs], [1, 2, ['Cantonese', 'Thai']]);
  assert.deepEqual((await read('classCodes/AAA-111')).roster.map(r => r.id), ['L2']); assert.deepEqual((await read('classCodes/BBB-222')).roster.map(r => r.id), ['L3', 'L1']);
  assert.deepEqual([(await read('users/u1')).classId, (await read('users/u1')).movedFrom, (await read('classes/b/secrets/L1')).pin], ['b', ['a'], done.pin]);
  assert.ok(await read('classes/a/answers/x')); assert.equal((await read('classes/a/movedLearners/L1')).toName, 'B1 Evening');
  assert.deepEqual([(await read('chats/g')).members, (await read('chats/d')).members], [['teacher', 'L2'], ['teacher', 'L1']]);
  assert.deepEqual([await read('classes/a/avatars/fox'), (await read('classes/b/avatars/fox')).uid], [undefined, 'u1']);
  assert.equal((await learnerDiscussionTimelineFor(db, teacher, { classId: 'a', learnerId: 'L1', learnerUid: 'u1' })).entries.length, 1);
  // Asked again: they are there, with the same PIN, and nothing is counted twice.
  assert.deepEqual(await move(), done); assert.equal((await read('classes/b')).learnerCount, 2); assert.equal(sets.length, 1);

  // Who may read where somebody went, and that no browser writes it.
  const as = uid => env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore();
  for (const uid of ['teacher', 'helper', 'looker']) await assertSucceeds(getDocs(collection(as(uid), 'classes/a/movedLearners')));
  for (const uid of ['u1', 'u2', 'stranger']) await assertFails(getDoc(doc(as(uid), 'classes/a/movedLearners/L1')));
  await assertFails(setDoc(doc(as('teacher'), 'classes/a/movedLearners/L9'), { displayName: 'X' })); await assertFails(deleteDoc(doc(as('teacher'), 'classes/a/movedLearners/L1')));
  // They are in the new class, and out of the old one.
  await assertSucceeds(getDoc(doc(as('u1'), 'classes/b'))); await assertFails(getDoc(doc(as('u1'), 'classes/a'))); await assertFails(getDoc(doc(as('u1'), 'classes/a/answers/x')));
  // A new name reaches the class they left.
  await rename('Leon Wang', teacher, { classId: 'b' }); assert.equal((await read('classes/a/movedLearners/L1')).displayName, 'Leon Wang');
  // And back: the old work is theirs again.
  await move({ classId: 'b', toClassId: 'a' });
  assert.deepEqual([(await read('users/u1')).movedFrom, await read('classes/a/movedLearners/L1'), !!(await read('classes/b/movedLearners/L1')), (await read('classes/a')).learnerCount, (await read('classes/b')).learnerCount], [['b'], undefined, true, 2, 1]);
  // When their account goes, so do their voice recordings in the class they left, and not their other files.
  await put('classes/b/files/v', { owner: 'u1', use: 'say' }); await put('classes/b/files/w', { owner: 'u1' });
  await put('classes/a/support/L1', { script: true });
  await deleteLearnerIdentityForClass(db, identities, teacher, { classId: 'a', learnerId: 'L1' });
  assert.equal(await read('classes/a/support/L1'), undefined);
  assert.deepEqual([await read('classes/b/files/v'), !!(await read('classes/b/files/w'))], [undefined, true]);

  // What stops a move, with nothing changed.
  await reset();
  await refused(() => move({ toClassId: 'a' }), says('invalid-argument')); await refused(() => move({ toClassId: 'none' }), says('not-found'));
  await refused(() => move({}, { uid: 'helper', token: {} }), says('permission-denied')); // teaches one of the two only
  await put('classCodes/BBB-222', { classId: 'b', roster: [{ id: 'L3', name: 'leo wong' }] }); await refused(() => move(), says('already-exists', /in B1 Evening/));
  await reset(); await db.doc('classes/b').update({ status: 'archived' }); await refused(() => move(), says('failed-precondition', /archived/));
  await reset(); await db.doc('classes/b').update({ status: 'session' }); await refused(() => move(), says('failed-precondition'));
  await reset(); await db.doc('classes/a/learners/L1').update({ teacherUid: 'stranger' }); await refused(() => move(), says('failed-precondition', /of their own/)); await refused(() => rename('New'), says('failed-precondition', /of their own/));
  await reset(); await db.doc('users/u1').update({ classId: 'b' }); await refused(() => move(), says('failed-precondition')); await refused(() => rename('New'), says('failed-precondition'));

  // In the live lesson now, then only online, then after it.
  await reset();
  const ago = ms => Timestamp.fromMillis(T0 - ms);
  await put('classes/a/live/state', { teaching: true, itemId: 'i1', updatedAt: ago(1000) }); await put('classes/a/presence/u1', { itemId: 'i1', at: ago(1000) });
  await refused(() => move(), says('failed-precondition', /live lesson/));
  await db.doc('classes/a/presence/u1').update({ at: ago(200_000) }); await move();

  // An exam not handed in: with time left, over, and closed by the teacher.
  for (const [exam, minutes, started, item, stops] of [['i_', null, 60_000, {}, true], ['i_', 30, 60_000, {}, true], ['i_', 30, 31 * 60_000, {}, false], ['i_', null, 60_000, { locked: true }, false], ['t_', null, 60_000, {}, true]]) {
    await reset(); const whole = exam === 'i_';
    await put('classes/a/items/e', { title: 'Unit 3 test', type: whole ? 'exam' : 'lesson', ...(whole ? { exam: { minutes } } : {}), ...item }); await put('classes/a/items/e/tasks/t', { title: 'Writing test', ...(whole ? {} : { exam: { minutes } }) });
    await put(`classes/a/examRuns/${exam}${whole ? 'e' : 't'}_u1`, { uid: 'u1', scope: exam + (whole ? 'e' : 't'), startMs: T0 - started, submittedMs: null });
    if (stops) await refused(() => move(), says('failed-precondition', whole ? /“Unit 3 test”/ : /“Writing test”/)); else await move();
  }

  // An organisation's limit: counted when they come into it, not when they move inside it.
  const org = (learners, limit) => put('orgs/o', { name: 'Harbour School', teachers: { teacher: {} }, limits: { learners: limit }, usage: { learners } });
  await reset(); await org(9, 10); await db.doc('classes/b').update({ org: 'o' }); await move(); assert.equal((await read('orgs/o')).usage.learners, 10);
  await reset(); await org(10, 10); await db.doc('classes/b').update({ org: 'o' }); await refused(() => move(), says('resource-exhausted', /limit of 10 learners/));
  await db.doc('classes/a').update({ org: 'o' }); await move(); assert.equal((await read('orgs/o')).usage.learners, 10);
  await reset(); await org(1, 10); await db.doc('orgs/o').update({ teachers: {} }); await db.doc('classes/b').update({ org: 'o' }); await refused(() => move(), says('failed-precondition', /only its own teachers/));

  // The sign-in can't be changed: nobody moves. The write after it fails: the old PIN is put back.
  await reset(); breaks = Error('unavailable'); await refused(() => move(), /unavailable/); breaks = null;
  const failing = new Proxy(db, { get: (o, k) => (k === 'runTransaction' ? fn => db.runTransaction(async tx => { await fn(tx); throw Error('write lost'); }) : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) });
  await refused(() => move({}, teacher, failing), /write lost/); assert.deepEqual(sets.at(-1), ['u1', 'AAA-111#1234']);
  await put('classes/a/secrets/L1', { own: true, kind: 'password' }); await assert.rejects(() => move({}, teacher, failing), /write lost/);
  assert.deepEqual(sets.at(-1), ['u1', `AAA-111#${(await read('classes/a/secrets/L1')).pin}`]); assert.ok(await read('classes/a/learners/L1'));
  // Two teachers move the same learner at once: one place, one PIN that works.
  await reset(); const [one, two] = await Promise.all([move(), move()]); assert.equal(one.pin, two.pin); assert.deepEqual(sets.at(-1), ['u1', `BBB-222#${one.pin}`]); assert.equal((await read('classes/b')).learnerCount, 2);
  console.log('Learner names and moves: all passed');
} finally { await env.cleanup(); await deleteApp(app); }
