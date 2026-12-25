// Working out again who may only suggest, once, after the release that needs it (scripts/collab-suggest-access.mjs).
// npx firebase-tools emulators:exec --only firestore,database --config firebase.notebook.json --project demo-notebook "node test/collab-suggest-access.mjs"
import assert from 'node:assert/strict';
import { refreshSuggestAccess } from '../scripts/collab-suggest-access.mjs';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_DATABASE_EMULATOR_HOST) throw Error('Disposable emulators are required.');
const { initializeApp } = await import('../functions/node_modules/firebase-admin/lib/esm/app/index.js');
const { getFirestore } = await import('../functions/node_modules/firebase-admin/lib/esm/firestore/index.js');
const { getDatabase } = await import('../functions/node_modules/firebase-admin/lib/esm/database/index.js');
initializeApp({ projectId: 'demo-suggest-access', databaseURL: 'https://demo-suggest-access-default-rtdb.firebaseio.com' });
const db = getFirestore(), rt = getDatabase(), read = async (p) => (await rt.ref(p).get()).val();

await db.doc('sharedDocs/f1').set({ owner: 'ann', docKey: 'k1', kind: 'doc', members: { bob: { role: 'suggest' }, cat: { role: 'edit' } } });
await db.doc('sharedDocs/f2').set({ owner: 'ann', docKey: 'k2', kind: 'doc', members: { cat: { role: 'edit' } } });
await db.doc('sharedDocs/f3').set({ owner: 'ann', docKey: 'k3', kind: 'doc', members: {} });
await db.doc('sharedDocs/f4').set({ owner: 'dan', docKey: 'k3', kind: 'doc', members: {} }); // a second record of the same document
// An older copy of a lesson: another teacher's class with the same document, which it could open until now. The
// groups' texts are each class's own. A third class names it too, and never had it.
const W = (docKey) => ({ type: 'doc', content: [{ type: 'collab', attrs: { docKey, scope: 'class' } }, { type: 'paragraph' }] });
await db.doc('classes/first').set({ teacherId: 'ann' });
await db.doc('classes/first/collabs/w1').set({ scope: 'class', modes: ['edit'] });
await db.doc('classes/first/items/i/tasks/t').set({ content: W('w1') });
for (const [c, uid] of [['second', 'dan'], ['third', 'eve']]) {
  await db.doc(`classes/${c}`).set({ teacherId: uid });
  await db.doc(`classes/${c}/collabs/w1`).set({ scope: 'class', modes: ['edit'], title: 'Together' });
  await db.doc(`classes/${c}/items/i`).set({ type: 'lesson' });
  await db.doc(`classes/${c}/items/i/tasks/t`).set({ title: 'Write', content: null, restricted: true });
  await db.doc(`classes/${c}/items/i/tasks/t/private/body`).set({ content: W('w1') });
  await db.doc(`classes/${c}/items/i/tasks/t/versions/v`).set({ content: W('w1'), at: new Date(5) });
}
await rt.ref().update({ 'collabAccess/w1': { read: { dan: true }, edit: { dan: true }, version: 5 }, 'collabAccess/w1~t': { read: { dan: true }, edit: { dan: true }, version: 5 }, 'collabAccessIndex/w1': { keys: { w1: true, 'w1~t': true }, version: 5 }, 'collab/w1': { snap: { s: 'words' }, ids: { 7: 'dan' }, aw: { 7: 'here' } }, 'collab/w1~t': { snap: { s: 'start' } } });
await db.doc('classes/c1').set({ teacherId: 'ann' });
await db.doc('classes/c1/members/lea').set({ learnerId: 'lea' });
await db.doc('classes/c1/collabs/d1').set({ scope: 'class', modes: ['suggest', 'comment'], kind: 'doc' });
const start = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Correct this.' }] }] };
await db.doc('classes/c1/items/i1').set({ type: 'lesson' });
await db.doc('classes/c1/items/i1/tasks/t1').set({ content: { type: 'doc', content: [{ type: 'collab', attrs: { docKey: 'd1', start, textSize: 10.5 } }] } });
// As it was kept before: somebody who can only suggest could write, from a change later than the file's own.
const later = Date.now() + 1;
await rt.ref().update({ 'collabAccess/k1': { read: { ann: true, bob: true, cat: true }, edit: { ann: true, bob: true, cat: true }, version: later }, 'collabAccessIndex/k1': { keys: { k1: true }, version: later }, 'collabAccess/d1': { read: { ann: true, lea: true }, edit: { ann: true, lea: true }, version: 5 }, 'collabAccessIndex/d1': { keys: { d1: true }, version: 5 }, 'collabAccess/k2': { read: { ann: true, cat: true }, edit: { ann: true, cat: true }, comment: { ann: true, cat: true }, flags: { ann: true }, version: 5 }, 'collabAccessIndex/k2': { keys: { k2: true }, version: 5 }, 'collabAccess/k3': { read: { dan: true }, edit: { dan: true }, version: 5 }, 'collabAccessIndex/k3': { keys: { k3: true }, version: 5 }, 'collab/k1/u/a': { u: 'x' } });
await new Promise((r) => setTimeout(r, 5));

const want = { done: false, documents: 5, changed: 4, starts: 1, shared: 2, twoClasses: 1, twoFiles: 1 };
assert.deepEqual(await refreshSuggestAccess(db, rt), { ...want, words: 0 });
assert.equal(await read('collabAccessIndex/w1/owner'), null); assert.ok((await db.doc('classes/second/collabs/w1').get()).exists);
assert.equal(await read('collabAccess/k1/edit/bob'), true, 'a rehearsal writes nothing');
assert.deepEqual(await refreshSuggestAccess(db, rt, { write: true }), { ...want, words: 2 });
assert.deepEqual(await read('collabAccess/k1/edit'), { ann: true, cat: true });
assert.deepEqual(await read('collabAccess/k1/suggest'), { bob: true });
assert.deepEqual(await read('collabAccess/d1/edit'), { ann: true });
assert.deepEqual(await read('collabAccess/d1/suggest'), { lea: true });
assert.deepEqual(await read('collabAccess/k3/edit'), { ann: true }, 'for the record it was made for');
assert.deepEqual(await read('collab/k1/u/a'), { u: 'x' }, 'what is written stays');
assert.equal(await read('collabAccess/k2/version'), 5, 'one that is right already isn’t written');
assert.equal(await read('collabAccessIndex/k2/owner/record'), 'sharedDocs/f2');
assert.deepEqual([await read('collabAccess/w1/edit'), await read('collab/w1/snap/s')], [{ ann: true }, 'words'], 'the first class has its document');
assert.deepEqual((await db.doc('classes/first/items/i/tasks/t').get()).get('content'), W('w1'));
assert.deepEqual([await read('collab/w1-second'), await read('collab/w1-second~t/snap/s'), await read('collabAccess/w1-second/edit')], [{ snap: { s: 'words' }, ids: { 7: 'dan' } }, 'start', { dan: true }], 'the second has its own, with the words');
assert.deepEqual([await read('collab/w1-third'), await read('collabAccess/w1-third/edit')], [null, { eve: true }], 'one that couldn’t read them has an empty one');
for (const c of ['second', 'third']) {
  const at = db.doc(`classes/${c}/items/i/tasks/t`);
  assert.deepEqual((await at.collection('private').doc('body').get()).get('content'), W(`w1-${c}`)); assert.deepEqual((await at.collection('versions').doc('v').get()).get('content'), W(`w1-${c}`));
  assert.deepEqual([(await db.doc(`classes/${c}/collabs/w1-${c}`).get()).get('title'), (await db.doc(`classes/${c}/collabs/w1`).get()).exists], ['Together', false]);
}
const kept = (await db.doc('classes/c1/collabs/d1').get()).data();
assert.deepEqual(JSON.parse(kept.start), start); assert.equal(kept.textSize, 10.5);
assert.equal((await refreshSuggestAccess(db, rt, { write: true })).done, true, 'once');

// The first text of a lesson's document, for learners who can only suggest.
const { databaseStore } = await import('../functions/collab/suggest.js'), { suggestionKeeper, firstText } = await import('../functions/collab/suggest-core.js');
const keeper = suggestionKeeper(databaseStore(rt, db));
assert.equal(await keeper('zoe', { key: 'd1', start: 'c1' }), 'refused');
assert.equal(await keeper('lea', { key: 'd1', start: 'c2' }), 'ok'); assert.equal(await read('collab/d1/u'), null, 'another class');
// Who is writing is saved first here, as a page may do.
const Y = await import('yjs'), page = new Y.Doc(); new Y.PermanentUserData(page).setUserMapping(page, page.clientID, 'lea');
assert.equal(await keeper('lea', { key: 'd1', update: Buffer.from(Y.encodeStateAsUpdate(page)).toString('base64'), client: page.clientID }), 'ok');
assert.equal(Object.values(await read('collab/d1/u')).length, 1);
await Promise.all([keeper('lea', { key: 'd1', start: 'c1' }), keeper('lea', { key: 'd1', start: 'c1' })]);
const rows = Object.values(await read('collab/d1/u')); assert.equal(rows.length, 2, 'once, whoever is first'); assert.equal(rows.filter((r) => r.by === 'start').length, 1);
const doc = firstText({ content: start.content, pt: 10.5 });
assert.equal(doc.getXmlFragment('default').toString(), '<paragraph>Correct this.</paragraph>'); assert.equal(doc.getMap('layout').get('pt'), 10.5);
console.log('PASS Who may only suggest is worked out again once, with the starting texts their documents need');
process.exit(0);
