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
await db.doc('classes/c1').set({ teacherId: 'ann' });
await db.doc('classes/c1/members/lea').set({ learnerId: 'lea' });
await db.doc('classes/c1/collabs/d1').set({ scope: 'class', modes: ['suggest', 'comment'], kind: 'doc' });
const start = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Correct this.' }] }] };
await db.doc('classes/c1/items/i1').set({ type: 'lesson' });
await db.doc('classes/c1/items/i1/tasks/t1').set({ content: { type: 'doc', content: [{ type: 'collab', attrs: { docKey: 'd1', start, textSize: 10.5 } }] } });
// As it was kept before: somebody who can only suggest could write, from a change later than the file's own.
const later = Date.now() + 1;
await rt.ref().update({ 'collabAccess/k1': { read: { ann: true, bob: true, cat: true }, edit: { ann: true, bob: true, cat: true }, version: later }, 'collabAccessIndex/k1': { keys: { k1: true }, version: later }, 'collabAccess/d1': { read: { ann: true, lea: true }, edit: { ann: true, lea: true }, version: 5 }, 'collabAccessIndex/d1': { keys: { d1: true }, version: 5 }, 'collabAccess/k2/version': 5, 'collabAccess/k3': { read: { dan: true }, edit: { dan: true }, version: 5 }, 'collabAccessIndex/k3': { keys: { k3: true }, version: 5 }, 'collab/k1/u/a': { u: 'x' } });
await new Promise((r) => setTimeout(r, 5));

assert.deepEqual(await refreshSuggestAccess(db, rt), { done: false, files: 3, lessons: 1, starts: 1 });
assert.equal(await read('collabAccess/k1/edit/bob'), true, 'a rehearsal writes nothing');
assert.deepEqual(await refreshSuggestAccess(db, rt, { write: true }), { done: false, files: 3, lessons: 1, starts: 1 });
assert.deepEqual(await read('collabAccess/k1/edit'), { ann: true, cat: true });
assert.deepEqual(await read('collabAccess/k1/suggest'), { bob: true });
assert.deepEqual(await read('collabAccess/d1/edit'), { ann: true });
assert.deepEqual(await read('collabAccess/d1/suggest'), { lea: true });
assert.deepEqual(await read('collabAccess/k3/edit'), { ann: true }, 'for the record it was made for');
assert.deepEqual(await read('collab/k1/u/a'), { u: 'x' }, 'what is written stays');
assert.deepEqual(await read('collabAccess/k2'), { version: 5 }, 'other documents are left alone');
const kept = (await db.doc('classes/c1/collabs/d1').get()).data();
assert.deepEqual(JSON.parse(kept.start), start); assert.equal(kept.textSize, 10.5);
assert.equal((await refreshSuggestAccess(db, rt, { write: true })).done, true, 'once');

// The first text of a lesson's document, for learners who can only suggest.
const { databaseStore } = await import('../functions/collab/suggest.js'), { suggestionKeeper, firstText } = await import('../functions/collab/suggest-core.js');
const keeper = suggestionKeeper(databaseStore(rt, db));
assert.equal(await keeper('zoe', { key: 'd1', start: 'c1' }), 'refused');
assert.equal(await keeper('lea', { key: 'd1', start: 'c2' }), 'ok'); assert.equal(await read('collab/d1/u'), null, 'another class');
await Promise.all([keeper('lea', { key: 'd1', start: 'c1' }), keeper('lea', { key: 'd1', start: 'c1' })]);
const rows = Object.values(await read('collab/d1/u')); assert.equal(rows.length, 1, 'once, whoever is first');
const doc = firstText({ content: start.content, pt: 10.5 });
assert.equal(doc.getXmlFragment('default').toString(), '<paragraph>Correct this.</paragraph>'); assert.equal(doc.getMap('layout').get('pt'), 10.5);
console.log('PASS Who may only suggest is worked out again once, with the starting texts their documents need');
process.exit(0);
