// A shared document's words belong to the record they were made for (functions/collab/owner.js), with the real
// functions and rules in the Firestore and Realtime Database emulators.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { get, ref, set } from 'firebase/database';
import { initializeApp } from '../functions/node_modules/firebase-admin/lib/esm/app/index.js';
import { getFirestore } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { getDatabase } from '../functions/node_modules/firebase-admin/lib/esm/database/index.js';
import { inlineDocumentAccessChanged, sharedDocumentAccessChanged, syncInlineDocumentAccess, syncSharedDocumentAccess } from '../functions/collab/access.js';
import { ownsWords } from '../functions/collab/owner.js';
import { purgeFileBin } from '../scripts/file-bin-cleanup.mjs';

const { FIRESTORE_EMULATOR_HOST: fs, FIREBASE_DATABASE_EMULATOR_HOST: rt } = process.env;
if (!fs || !rt) throw Error('The Firestore and Realtime Database emulators are required.');
const projectId = 'demo-document-owner';
initializeApp({ projectId, databaseURL: `https://${projectId}.firebaseio.com` });
const db = getFirestore(), realtime = getDatabase();
const at = (host) => ({ host: host.split(':')[0], port: Number(host.split(':')[1]) });
const env = await initializeTestEnvironment({ projectId, firestore: { ...at(fs), rules: await readFile('firestore.rules', 'utf8') }, database: { ...at(rt), rules: await readFile('database.rules.json', 'utf8') } });
await env.clearFirestore();
await realtime.ref().set(null);
const access = async (key) => (await realtime.ref(`collabAccess/${key}`).get()).val();
const edits = async (key) => Object.keys((await access(key))?.edit ?? {}).sort();
const file = (id, owner, docKey, more = {}) => db.doc(`sharedDocs/${id}`).set({ owner, docKey, kind: 'doc', title: id, members: {}, memberIds: [], ...more });
// What the site's own triggers are given.
const changed = async (path, write) => {
  const before = await db.doc(path).get(); await write(); const after = await db.doc(path).get();
  const [a, id, b, base] = path.split('/'), event = { data: { before, after }, params: b ? { classId: id, baseKey: base } : { docId: id }, time: new Date().toISOString() };
  await (a === 'classes' ? inlineDocumentAccessChanged : sharedDocumentAccessChanged).run(event);
};
let done = 0;
const check = async (name, run) => { await run(); done++; console.log('PASS', name); };

try {
  for (const uid of ['ada', 'ben', 'cem']) await db.doc(`users/${uid}`).set({ role: 'teacher' });
  await db.doc('classes/a').set({ teacherId: 'ada', name: 'A', coTeachers: { cem: { role: 'co' } } });
  await db.doc('classes/b').set({ teacherId: 'ben', name: 'B' });
  await db.doc('classes/c').set({ teacherId: 'cem', name: 'C' });
  await db.doc('classes/a/members/la').set({ learnerId: 'la' });
  await db.doc('classes/c/members/lc').set({ learnerId: 'lc' });

  await check('a new file: its owner and the people it is shared with, by the rules too', async () => {
    await changed('sharedDocs/one', () => file('one', 'ada', 'k1', { members: { ben: { role: 'view' } }, memberIds: ['ben'] }));
    assert.deepEqual(await edits('k1'), ['ada']);
    assert.ok((await access('k1')).read.ben);
    await assertSucceeds(set(ref(env.authenticatedContext('ada').database(), 'collab/k1/snap'), { s: 'words' }));
    await assertFails(set(ref(env.authenticatedContext('ben').database(), 'collab/k1/snap'), { s: 'other' }));
  });
  await check('another file with the same key changes nothing, whatever happens to it', async () => {
    await changed('sharedDocs/two', () => file('two', 'ben', 'k1'));
    assert.deepEqual(await edits('k1'), ['ada']);
    await syncSharedDocumentAccess(db, realtime, 'two', Date.now() + 60_000);
    assert.deepEqual(await edits('k1'), ['ada']);
    await changed('sharedDocs/two', () => db.doc('sharedDocs/two').update({ deletedAt: 1, purgeRequestedAt: 1 }));
    assert.equal(await ownsWords(db, realtime, 'k1', { id: 'two', owner: 'ben' }), false);
    await purgeFileBin(db, realtime);
    assert.equal((await db.doc('sharedDocs/two').get()).exists, false);
    assert.equal((await realtime.ref('collab/k1/snap/s').get()).val(), 'words', 'the words stay with their own file');
    await changed('sharedDocs/three', () => file('three', 'ben', 'k1'));
    await changed('sharedDocs/three', () => db.doc('sharedDocs/three').delete());
    assert.deepEqual(await edits('k1'), ['ada']);
  });
  await check('nor does a class that lists it, until its owner shares it there', async () => {
    await changed('classes/b/collabs/k1', () => db.doc('classes/b/collabs/k1').set({ scope: 'class', modes: ['edit'] }));
    assert.deepEqual(await edits('k1'), ['ada']);
    await changed('sharedDocs/one', () => db.doc('sharedDocs/one').update({ classes: { b: { role: 'comment', name: 'B' } } }));
    assert.deepEqual(await edits('k1'), ['ada', 'ben']);
    await changed('sharedDocs/one', () => db.doc('sharedDocs/one').update({ classes: {} }));
    assert.deepEqual(await edits('k1'), ['ada']);
  });
  await check('a document from before: the record made first, even after another was used', async () => {
    await file('old', 'ada', 'k2');
    await file('newer', 'ben', 'k2');
    await realtime.ref('collabAccessIndex/k2').set({ keys: { k2: true }, version: 5 });
    await realtime.ref('collabAccess/k2').set({ read: { ben: true }, edit: { ben: true }, version: 5 });
    await syncSharedDocumentAccess(db, realtime, 'newer');
    assert.deepEqual(await edits('k2'), ['ben'], 'a record that isn’t its own changes nothing');
    await syncSharedDocumentAccess(db, realtime, 'old');
    assert.deepEqual(await edits('k2'), ['ada']);
    assert.equal((await realtime.ref('collabAccessIndex/k2/owner/record').get()).val(), 'sharedDocs/old');
  });
  await check('a class’s document: not another class’s, nor a file’s, nor one of its copies’', async () => {
    await changed('classes/a/collabs/k3', () => db.doc('classes/a/collabs/k3').set({ scope: 'class', modes: ['edit'], fileDoc: '' }));
    assert.deepEqual(await edits('k3'), ['ada', 'cem', 'la']);
    await changed('classes/b/collabs/k3', () => db.doc('classes/b/collabs/k3').set({ scope: 'class', modes: ['edit'] }));
    assert.deepEqual(await edits('k3'), ['ada', 'cem', 'la']);
    await changed('classes/b/collabs/k3', () => db.doc('classes/b/collabs/k3').delete());
    await changed('sharedDocs/four', () => file('four', 'ben', 'k3'));
    assert.deepEqual(await edits('k3'), ['ada', 'cem', 'la']);
    await changed('classes/a/collabs/k4', () => db.doc('classes/a/collabs/k4').set({ scope: 'solo', modes: ['edit'] }));
    assert.deepEqual(await edits('k4~lla'), ['ada', 'cem', 'la']);
    await changed('classes/b/collabs/k4~lla', () => db.doc('classes/b/collabs/k4~lla').set({ scope: 'class', modes: ['edit'] }));
    await changed('sharedDocs/five', () => file('five', 'ben', 'k4~lla'));
    assert.deepEqual(await edits('k4~lla'), ['ada', 'cem', 'la']);
  });
  await check('“The same one” in another class of a teacher of the first: both classes have it, and keep it', async () => {
    await changed('classes/c/collabs/k3', () => db.doc('classes/c/collabs/k3').set({ scope: 'class', modes: ['edit'] }));
    assert.deepEqual(await edits('k3'), ['ada', 'cem', 'la', 'lc']);
    await syncInlineDocumentAccess(db, realtime, 'a', 'k3');
    assert.deepEqual(await edits('k3'), ['ada', 'cem', 'la', 'lc']);
    // Its own class has gone for good: the other goes on, and nobody else can take it up.
    await changed('classes/a/collabs/k3', async () => { await db.doc('classes/a/collabs/k3').delete(); await db.doc('classes/a').delete(); });
    assert.deepEqual(await edits('k3'), ['cem', 'lc']);
    await db.doc('classes/a').set({ teacherId: 'ben', name: 'Again' });
    await changed('classes/a/collabs/k3', () => db.doc('classes/a/collabs/k3').set({ scope: 'class', modes: ['edit'] }));
    assert.deepEqual(await edits('k3'), ['cem', 'lc']);
  });
  await check('a copy that still names the file it came from has its own words', async () => {
    await changed('classes/c/collabs/k5', () => db.doc('classes/c/collabs/k5').set({ scope: 'class', modes: ['edit'], fileDoc: 'one' }));
    assert.deepEqual(await edits('k5'), ['cem', 'lc']);
  });
  await check('a deleted file closes its words, and the key isn’t anybody else’s after', async () => {
    await changed('sharedDocs/one', () => db.doc('sharedDocs/one').delete());
    assert.equal(await access('k1').then((a) => a.read), undefined);
    await changed('sharedDocs/one', () => file('one', 'ben', 'k1'));
    assert.deepEqual(await edits('k1'), []);
  });
  await check('the rules: a file keeps its owner and its key; only the server says whose words they are', async () => {
    const ada = env.authenticatedContext('ada', { email: 'ada@example.com', email_verified: true });
    await assertSucceeds(updateDoc(doc(ada.firestore(), 'sharedDocs/old'), { title: 'New name' }));
    await assertFails(updateDoc(doc(ada.firestore(), 'sharedDocs/old'), { docKey: 'k3' }));
    await assertFails(updateDoc(doc(ada.firestore(), 'sharedDocs/old'), { owner: 'ben' }));
    await assertSucceeds(setDoc(doc(ada.firestore(), 'sharedDocs/old'), { title: 'Again' }, { merge: true }));
    await assertFails(set(ref(ada.database(), 'collabAccessIndex/k2/owner'), { record: 'sharedDocs/x', by: 'ada' }));
    await assertFails(get(ref(ada.database(), 'collabAccessIndex/k2')));
  });
  console.log(`PASS: ${done} checks of whose a document's words are.`);
} finally { await env.cleanup(); }
process.exit(0);
