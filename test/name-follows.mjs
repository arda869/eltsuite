// A teacher's new name reaches every place their colleagues and learners see it (functions/accounts/name-follows.js).
// Against the Firestore emulator: firebase emulators:exec --only firestore --project demo-phase2-security "node test/name-follows.mjs"
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'demo-phase2-security' });
const { nameFollows } = await import('../functions/accounts/name-follows.js');
const db = getFirestore(), put = (path, data) => db.doc(path).set(data), read = async (path) => (await db.doc(path).get()).data();
const me = 'arda-1', T = (name, more = {}) => ({ name, role: 'edit', kind: 'teacher', ...more });
await Promise.all([
  put(`users/${me}`, { role: 'teacher', displayName: 'Arda Yıldız' }), put(`users/${me}/colleagues/tomas`, { name: 'Tomás' }), put(`users/${me}/colleagues/lena`, { name: 'Lena' }),
  put(`users/tomas/colleagues/${me}`, { name: 'Arda', email: 'arda@example.com' }),
  put('orgs/o1', { name: 'School', teachers: { [me]: { name: 'Arda', email: 'a' }, tomas: { name: 'Tomás', email: 't' } } }),
  put('classes/own', { teacherId: me, teacherIds: [me], teacherName: 'Arda', name: 'B1' }), put('classes/new', { teacherId: me, teacherIds: [me], name: 'A2' }),
  put('classes/shared', { teacherId: 'tomas', teacherIds: ['tomas', me], teacherName: 'Tomás', coTeachers: { [me]: { role: 'co', name: 'Arda', email: 'a' } } }),
  put('chats/c1', { kind: 'dm', members: [me, 'tomas'], names: { [me]: 'Arda', tomas: 'Tomás' }, last: { by: me, name: 'Arda', text: 'Hello' } }),
  put('sharedDocs/mine', { owner: me, ownerName: 'Arda', title: 'Plan', members: {}, memberIds: [], updatedAt: 5 }),
  put('sharedDocs/theirs', { owner: 'tomas', ownerName: 'Tomás', title: 'Quiz', members: { [me]: T('Arda'), lena: T('Lena') }, memberIds: [me, 'lena'] }),
  put('sharedFolders/f1', { owner: me, ownerName: 'Arda', name: 'Year 9', members: {}, memberIds: [] }), put('sharedFolders/org', { owner: me, ownerName: 'School', org: 'o1', members: { [me]: T('Arda') }, memberIds: [me] }),
  put('shares/s1', { owner: me, ownerName: 'Arda', people: ['tomas'] }), put('shares/s2', { owner: 'tomas', ownerName: 'Tomás', people: [me] }),
]);
const follow = (before, after) => nameFollows(db, me, { role: 'teacher', displayName: before }, { role: 'teacher', displayName: after }), now = 'Arda Yıldız';
assert.equal(await follow(now, now), 0, 'nothing to do when the name is the same');
assert.equal(await follow('Arda', 'Ardo'), 0, 'an older change that comes late brings nothing back');
assert.equal(await nameFollows(db, me, { role: 'learner', displayName: 'A' }, { role: 'learner', displayName: now }), 0, 'learners’ names have their own way');
assert.ok((await follow('Arda', now)) >= 9);
assert.deepEqual(await read(`users/tomas/colleagues/${me}`), { name: now, email: 'arda@example.com' });
assert.equal(await read(`users/lena/colleagues/${me}`), undefined, 'a colleague who took them out isn’t given them back');
const org = await read('orgs/o1'); assert.deepEqual([org.teachers[me].name, org.teachers[me].email, org.teachers.tomas.name], [now, 'a', 'Tomás']);
assert.equal((await read('classes/own')).teacherName, now); assert.equal('teacherName' in (await read('classes/new')), false);
const shared = await read('classes/shared'); assert.deepEqual([shared.teacherName, shared.coTeachers[me].name, shared.coTeachers[me].role], ['Tomás', now, 'co']);
const chat = await read('chats/c1'); assert.deepEqual([chat.names[me], chat.names.tomas, chat.last.name], [now, 'Tomás', 'Arda'], 'what was sent keeps its name');
const mine = await read('sharedDocs/mine'); assert.deepEqual([mine.ownerName, mine.updatedAt], [now, 5], 'a file isn’t newer for it');
const theirs = await read('sharedDocs/theirs'); assert.deepEqual([theirs.ownerName, theirs.members[me].name, theirs.members[me].role, theirs.members.lena.name], ['Tomás', now, 'edit', 'Lena']);
assert.equal((await read('sharedFolders/f1')).ownerName, now); const lib = await read('sharedFolders/org'); assert.deepEqual([lib.ownerName, lib.members[me].name], ['School', now]);
assert.equal((await read('shares/s1')).ownerName, now); assert.equal((await read('shares/s2')).ownerName, 'Tomás');
assert.equal(await follow('Arda', now), 0, 'run again, it writes nothing');
console.log('A teacher’s new name follows: ok');
process.exit(0);
