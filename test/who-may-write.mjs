// Against a disposable Firestore: a teacher starts a chat with, adds to a group and rings only the learners of their
// classes and their colleagues. Learners write to their own class's people. Chats that are there stay as they were.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { groupWith, groupWithout } from '../src/lib/groupMembers.ts';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore } = need('firebase-admin/firestore');
const { startChatFor } = await import('../functions/messaging/start.js');
const rules = readFileSync('firestore.rules', 'utf8'), WHEN = 'timestamp.date(2027, 1, 15)';
const projectId = 'demo-who-may-write';
const app = initializeApp({ projectId }, 'who-may-write'), db = getFirestore(app);
const env = await initializeTestEnvironment({ projectId, firestore: { rules: rules.replace(WHEN, 'timestamp.date(2020, 1, 1)') } });
const older = await initializeTestEnvironment({ projectId: projectId + '-older', firestore: { rules: rules.replace(WHEN, 'timestamp.date(2100, 1, 1)') } });
try {
  const teachers = ['ana', 'viewer', 'co', 'friend', 'orgmate', 'outsider', 'boss', 'paused', 'superb'];
  const seed = async (put) => {
    for (const t of teachers) await put(`users/${t}`, { role: 'teacher', displayName: t });
    await put('accounts/ana', { org: 'o1' }); await put('accounts/orgmate', { org: 'o1' }); await put('accounts/paused', { suspended: true });
    await put('orgs/o1', { teachers: { ana: {}, orgmate: {} }, adminEmails: ['boss@example.com'] });
    await put('superAdmins/superb@example.com', {});
    await put('classes/c1', { teacherId: 'ana', teacherIds: ['viewer', 'co'], coTeachers: { viewer: { role: 'viewer' }, co: { role: 'co' } }, status: 'active', org: 'o1' });
    await put('classes/c2', { teacherId: 'outsider', status: 'active', messaging: { mode: 'free' } });
    await put('classes/c1/learners/mia', { authUid: 'miauid' }); await put('classes/c1/learners/leo', { authUid: 'leouid' }); await put('classes/c2/learners/zoe', { authUid: 'zoeuid' });
    await put('users/miauid', { role: 'learner', classId: 'c1', learnerId: 'mia' }); await put('users/zoeuid', { role: 'learner', classId: 'c2', learnerId: 'zoe' });
    await put('users/friend/colleagues/ana', { name: 'Ana', via: 'l1' }); await put('users/ana/colleagues/friend', { name: 'Friend' });
    // A name in one's own list alone says nothing about the other person.
    await put('users/ana/colleagues/outsider', { name: 'Outsider' });
    await put('chats/dm_ana_zoe', { kind: 'dm', members: ['ana', 'zoe'], names: { ana: 'Ana', zoe: 'Zoe' }, roles: { ana: 'teacher', zoe: 'learner' }, classId: 'c2', createdBy: 'ana', at: 1, lastAt: 1 });
    await put('chats/dm_ana_outsider', { kind: 'dm', members: ['ana', 'outsider'], names: {}, roles: { ana: 'teacher', outsider: 'teacher' }, classId: null, createdBy: 'ana', at: 1, lastAt: 1 });
  };
  await seed((path, data) => db.doc(path).set(data));
  await older.withSecurityRulesDisabled((c) => seed((path, data) => setDoc(doc(c.firestore(), path), data)));
  const token = (who) => (who.endsWith('uid') ? { email: `${who}@learners.lesson-lit.firebaseapp.com` } : { email: `${who}@example.com`, email_verified: true });
  const fire = (who, e = env) => e.authenticatedContext(who, token(who)).firestore();
  const person = (key) => ({ key, name: key[0].toUpperCase() + key.slice(1), role: ['mia', 'leo', 'zoe'].includes(key) ? 'learner' : 'teacher' });
  const chat = (me, others, extra = {}) => { const all = [me, ...others]; return { members: all, names: Object.fromEntries(all.map((k) => [k, person(k).name])), roles: Object.fromEntries(all.map((k) => [k, person(k).role])), classId: null, createdBy: me, at: 1, lastAt: 1, seen: { [me]: 1 }, kind: others.length > 1 ? 'group' : 'dm', ...extra }; };
  let n = Date.now();
  const direct = (who, others, extra, e = env) => setDoc(doc(collection(fire(who, e), 'chats'), 't' + ++n), { ...chat(who.replace(/uid$/, ''), others, extra) });

  // Straight from the page.
  await assertSucceeds(direct('ana', ['mia'], { classId: 'c1' })); await assertSucceeds(direct('co', ['mia'], { classId: 'c1' })); await assertSucceeds(direct('viewer', ['mia'], { classId: 'c1' }));
  await assertSucceeds(direct('ana', ['friend'])); await assertSucceeds(direct('ana', ['orgmate'])); await assertSucceeds(direct('ana', []));
  await assertSucceeds(direct('boss', ['mia'], { classId: 'c1' })); // the organisation's admin
  await assertSucceeds(direct('superb', ['outsider'])); await assertSucceeds(direct('superb', ['zoe'], { classId: 'c2' }));
  for (const [who, others, extra] of [['ana', ['zoe'], { classId: 'c2' }], ['ana', ['zoe'], { classId: 'c1' }], ['ana', ['zoe'], {}], ['ana', ['outsider'], {}], ['outsider', ['friend'], {}], ['outsider', ['mia'], { classId: 'c1' }], ['paused', ['friend'], {}],
    // Said to be a teacher, a learner is nobody's colleague.
    ['ana', ['zoe'], { roles: { ana: 'teacher', zoe: 'teacher' } }],
    ['ana', ['mia', 'zoe'], { classId: 'c1' }], ['ana', ['friend', 'orgmate'], {}]]) await assertFails(direct(who, others, extra));
  // Learners, as before.
  await assertSucceeds(direct('miauid', ['ana'], { classId: 'c1' })); await assertSucceeds(direct('miauid', ['viewer'], { classId: 'c1' })); await assertSucceeds(direct('miauid', ['leo'], { classId: 'c1' }));
  await assertFails(direct('miauid', ['outsider'], { classId: 'c1' })); await assertFails(direct('miauid', ['zoe'], { classId: 'c1' }));

  // Through the server.
  const ask = (who, data) => startChatFor(db, { uid: who, token: token(who) }, { me: who, ...data }), people = (...keys) => keys.map((k) => ({ key: k, name: person(k).name }));
  const read = async (id) => (await db.doc(`chats/${id}`).get()).data();
  const no = (run, words) => assert.rejects(run, (e) => e.code === 'permission-denied' && (!words || words.test(e.message)));
  for (const [who, key] of [['viewer', 'co'], ['co', 'ana'], ['ana', 'friend'], ['ana', 'orgmate'], ['co', 'leo'], ['viewer', 'leo'], ['boss', 'orgmate'], ['superb', 'outsider']]) {
    const { id } = await ask(who, { people: people(key) }), c = await read(id);
    assert.equal(id, 'dm_' + [who, key].sort().join('_')); assert.deepEqual([...c.members].sort(), [who, key].sort()); assert.equal(c.roles[key], person(key).role); assert.equal(c.classId, person(key).role === 'learner' ? 'c1' : null); assert.equal(c.createdBy, who);
    assert.equal((await ask(who, { people: people(key) })).id, id);
  }
  assert.equal((await ask('boss', { people: [{ key: 'leo', name: 'Leo', classId: 'c1' }] })).id, 'dm_boss_leo');
  await no(ask('ana', { people: people('outsider', 'mia') }), /^Outsider isn’t one of your learners or colleagues\. You can write to your own learners and your colleagues\.$/);
  await no(ask('outsider', { people: people('mia') })); await no(ask('outsider', { people: [{ key: 'mia', name: 'Mia', classId: 'c1' }] })); await no(ask('co', { people: people('friend') })); await no(ask('paused', { people: people('friend') })); await no(ask('miauid', { people: people('ana') }));
  // A learner known by their sign-in is found as the learner they are.
  assert.equal((await ask('ana', { people: [{ key: 'miauid', name: 'Mia' }] })).id, 'dm_ana_mia');
  // Those already writing to each other go on.
  assert.equal((await ask('ana', { people: people('outsider') })).id, 'dm_ana_outsider');
  for (const id of ['dm_ana_zoe', 'dm_ana_outsider']) { await assertSucceeds(getDoc(doc(fire('ana'), 'chats', id))); await assertSucceeds(setDoc(doc(fire('ana'), `chats/${id}/msgs/m1`), { by: 'ana', role: 'teacher', at: 2, text: 'Hello' })); await assertSucceeds(updateDoc(doc(fire('ana'), 'chats', id), { call: { url: 'x', at: 1 } })); }
  await assertSucceeds(setDoc(doc(fire('zoeuid'), 'chats/dm_ana_zoe/msgs/m2'), { by: 'zoe', role: 'learner', at: 3, text: 'Hi' }));

  // Groups.
  const { id: gid } = await ask('ana', { title: 'Reading club', people: people('mia', 'friend') });
  const g = await read(gid); assert.equal(g.kind, 'group'); assert.equal(g.title, 'Reading club'); assert.equal(g.classId, 'c1'); assert.deepEqual(g.roles, { ana: 'teacher', mia: 'learner', friend: 'teacher' });
  await ask('ana', { chatId: gid, people: people('leo', 'co') }); assert.deepEqual((await read(gid)).members, ['ana', 'mia', 'friend', 'leo', 'co']);
  await no(ask('ana', { chatId: gid, people: people('zoe') }), /^Zoe isn’t/); await no(ask('co', { chatId: gid, people: people('viewer') })); await no(ask('friend', { chatId: gid, people: people('orgmate') }));
  assert.equal((await read(gid)).members.length, 5);
  const now = await read(gid), mine = doc(fire('ana'), 'chats', gid);
  await assertFails(updateDoc(mine, groupWith(now, [person('zoe')]))); await assertFails(updateDoc(mine, groupWith(now, [person('viewer')])));
  await assertSucceeds(updateDoc(mine, groupWithout(now, 'leo')));
  // Someone out, someone else in, is adding too.
  await assertFails(updateDoc(mine, groupWith(groupWithout(now, 'co'), [person('zoe')])));

  // Ringing.
  const ring = (who, key, classId = null, e = env) => setDoc(doc(fire(who, e), 'callRings', key), { url: 'https://x.daily.co/r', title: 'B1', kind: 'video', classId, code: null, by: who, byName: who, at: 1 });
  for (const e of [env, older]) {
    for (const [who, key, c] of [['ana', 'mia', 'c1'], ['co', 'mia', 'c1'], ['viewer', 'mia', 'c1'], ['co', 'ana', 'c1'], ['co', 'viewer', 'c1'], ['ana', 'friend'], ['ana', 'orgmate'], ['superb', 'zoe'], ['boss', 'mia', 'c1']]) await assertSucceeds(ring(who, key, c, e));
    for (const [who, key, c] of [['ana', 'zoe', 'c1'], ['ana', 'zoe', 'c2'], ['ana', 'mia'], ['outsider', 'mia', 'c1'], ['ana', 'outsider'], ['miauid', 'ana', 'c1'], ['paused', 'friend']]) await assertFails(ring(who, key, c, e));
  }
  await assertSucceeds(getDoc(doc(fire('miauid'), 'callRings/mia')));

  // A page opened before the release starts its groups itself, for a class its teacher is in.
  await assertSucceeds(direct('ana', ['mia', 'leo'], { classId: 'c1' }, older)); await assertSucceeds(direct('ana', ['friend', 'orgmate'], {}, older));
  await assertFails(direct('ana', ['zoe', 'mia'], { classId: 'c2' }, older)); await assertFails(direct('ana', ['zoe'], { classId: 'c2' }, older));
  console.log('PASS teachers write to and ring their own learners and their colleagues; chats already there stay open.');
} finally { await env.cleanup(); await older.cleanup(); await deleteApp(app); }
