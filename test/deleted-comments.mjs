// Deleting a comment and bringing it back, with the real rules, the real function and real (empty) databases.
// npx firebase-tools emulators:exec --only firestore,database --project demo-deleted "node test/deleted-comments.mjs"
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { get, ref, set, update } from 'firebase/database';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, Timestamp } from 'firebase/firestore';

if (!process.env.FIREBASE_DATABASE_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) throw Error('Disposable emulators are required.');
const PROJECT = 'demo-deleted';
process.env.GCLOUD_PROJECT = PROJECT;
const { initializeApp, deleteApp } = await import('../functions/node_modules/firebase-admin/lib/esm/app/index.js');
const { getFirestore } = await import('../functions/node_modules/firebase-admin/lib/esm/firestore/index.js');
const admin = initializeApp({ projectId: PROJECT, databaseURL: 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app' });
const { commentStore, deletedComment } = await import('../functions/collab/deleted.js');
const { deletedComments, UNDO_MS } = await import('../functions/collab/deleted-core.js');
const { purgeDeletedComments } = await import('../scripts/file-bin-cleanup.mjs');
const at = (h) => { const [host, port] = h.split(':'); return { host, port: Number(port) }; };
// The function's own address for the live database, so it and the pages see the same one.
const fire = await initializeTestEnvironment({ projectId: PROJECT, firestore: { ...at(process.env.FIRESTORE_EMULATOR_HOST), rules: await readFile('firestore.rules', 'utf8') } });
const env = await initializeTestEnvironment({ projectId: 'lesson-lit-default-rtdb', database: { ...at(process.env.FIREBASE_DATABASE_EMULATOR_HOST), rules: await readFile('database.rules.json', 'utf8') } });
await env.clearDatabase(); await fire.clearFirestore();
const live = (uid) => env.authenticatedContext(uid).database(), db = (uid) => fire.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
const ask = async (uid, data) => deletedComment.run({ auth: uid ? { uid, token: { email: `${uid}@example.com` } } : undefined, data });
const val = async (path) => (await get(ref(live('owner'), path))).val(), full = getFirestore();
const kept = async () => (await full.collection('deletedComments').get()).size;
const seed = (data) => fire.withSecurityRulesDisabled(async (c) => { for (const [path, d] of Object.entries(data)) await setDoc(doc(c.firestore(), path), d); });

try {
  await env.withSecurityRulesDisabled(async (c) => {
    await set(ref(c.database(), 'collabAccess/doc'), { read: { owner: true, alice: true, bob: true, viewer: true }, edit: { owner: true }, comment: { owner: true, alice: true, bob: true }, peer: { mate: true }, flags: { owner: true } });
  });

  // A comment in a Collab document, with an answer and reactions from others.
  const c = 'collab/doc/c/one', here = { kind: 'doc', key: 'doc' };
  await assertSucceeds(set(ref(live('alice'), c), { by: 'alice', name: 'Alice', color: '#a33', text: 'Shorter?', quote: 'the cat', at: 10, spot: { tab: 'default', a: 'x', b: 'y' } }));
  await assertSucceeds(set(ref(live('bob'), `${c}/r/r1`), { by: 'bob', name: 'Bob', text: 'I agree', at: 11 }));
  await assertSucceeds(set(ref(live('bob'), `${c}/re/bob`), 'heart'));
  await assertSucceeds(update(ref(live('bob'), c), { resolved: true, resolvedBy: 'bob', resolvedAt: 12 }));
  const was = await val(c);
  await assert.rejects(ask('', { at: here, id: 'one' }), /Sign in/);
  for (const uid of ['bob', 'owner', 'viewer', 'mate', 'stranger']) assert.equal((await ask(uid, { at: here, id: 'one' })).status, 'refused', uid);
  for (const id of ['', '../u', 'one/r', 'a.b', null, 5, { a: 1 }]) assert.equal((await ask('alice', { at: here, id })).status, 'refused');
  for (const place of [undefined, { kind: 'doc' }, { kind: 'doc', key: 'doc/c' }, { kind: 'other', id: 'x' }, { kind: 'file', id: '../x' }, { kind: 'video', classId: 'k' }]) assert.equal((await ask('alice', { at: place, id: 'one' })).status, 'refused');
  assert.deepEqual(await val(c), was); assert.equal(await kept(), 0);
  let out = await ask('alice', { at: here, id: 'one' });
  assert.equal(out.status, 'ok'); assert.equal(await val(c), null); assert.equal(await kept(), 1);
  // What was deleted: nobody reads it, not even the person who wrote it, and no page writes there.
  for (const uid of ['alice', 'bob', 'owner']) {
    await assertFails(getDoc(doc(db(uid), 'deletedComments', out.kept))); await assertFails(getDocs(collection(db(uid), 'deletedComments')));
    await assertFails(setDoc(doc(db(uid), 'deletedComments', 'mine'), { by: uid, at: Date.now(), place: here, id: 'x', was: { by: 'bob', text: 'Not Bob' } })); await assertFails(deleteDoc(doc(db(uid), 'deletedComments', out.kept)));
  }
  // The rules still let nobody write it back by hand with other people's answers in it.
  await assertFails(set(ref(live('alice'), c), was)); await assertFails(set(ref(live('bob'), c), was));
  for (const uid of ['bob', 'owner', 'stranger']) assert.equal((await ask(uid, { restore: out.kept })).status, 'gone', uid);
  assert.equal((await ask('alice', { restore: 'nothing' })).status, 'gone');
  // What a page says about the comment is not listened to: only which one.
  assert.equal((await ask('alice', { restore: out.kept, was: { by: 'bob', text: 'Changed' }, id: 'two', at: { kind: 'doc', key: 'other' } })).status, 'ok');
  assert.deepEqual(await val(c), was, 'exactly as it was: author, words, times, answer, reaction, done'); assert.equal(await kept(), 0);
  assert.equal((await ask('alice', { restore: out.kept })).status, 'gone', 'once');

  // An answer: its writer only, and only while the comment it is under is there.
  assert.equal((await ask('alice', { at: here, id: 'one', reply: 'r1' })).status, 'refused');
  out = await ask('bob', { at: here, id: 'one', reply: 'r1' }); assert.equal(out.status, 'ok'); assert.equal(await val(`${c}/r`), null);
  assert.equal((await ask('bob', { restore: out.kept })).status, 'ok'); assert.deepEqual(await val(c), was);
  out = await ask('bob', { at: here, id: 'one', reply: 'r1' }); const all = await ask('alice', { at: here, id: 'one' });
  assert.equal((await ask('bob', { restore: out.kept })).status, 'gone'); assert.equal(await val(c), null);
  assert.equal((await ask('alice', { restore: all.kept })).status, 'ok'); assert.equal((await ask('bob', { restore: out.kept })).status, 'ok'); assert.deepEqual(await val(c), was);
  // Somebody who can't comment any more can't bring one back.
  out = await ask('alice', { at: here, id: 'one' });
  await env.withSecurityRulesDisabled((x) => set(ref(x.database(), 'collabAccess/doc/comment/alice'), null));
  assert.equal((await ask('alice', { restore: out.kept })).status, 'refused'); assert.equal((await ask('alice', { at: here, id: 'one' })).status, 'gone');
  await env.withSecurityRulesDisabled((x) => set(ref(x.database(), 'collabAccess/doc/comment/alice'), true));
  // Undo works for an hour, then what is left goes for good.
  const late = deletedComments(commentStore(full, { ref: () => { throw Error('not asked'); } }), { now: () => Date.now() + UNDO_MS + 5000 });
  assert.equal((await late('alice', { restore: out.kept })).status, 'gone');
  assert.equal(await purgeDeletedComments(full), 0); assert.equal(await kept(), 1);
  assert.equal(await purgeDeletedComments(full, Date.now() + UNDO_MS + 5000), 1); assert.equal(await kept(), 0);
  assert.equal((await ask('alice', { restore: out.kept })).status, 'gone');

  // Any other file: a comment's writer, the file's owner and its editors.
  await seed({
    'sharedDocs/pdf': { kind: 'pdf', owner: 'owner', members: { editor: { role: 'edit' }, rev: { role: 'comment' }, viewer: { role: 'view' } }, memberIds: ['editor', 'rev', 'viewer'] },
    'sharedDocs/pdf/comments/q': { by: 'rev', name: 'Rev', text: 'Page 2?', at: 1, done: true, spot: { page: 2, x: 0.1, y: 0.2 }, re: { owner: 'heart' } },
    'sharedDocs/pdf/comments/a1': { by: 'owner', name: 'Owner', text: 'Fixed', at: 2, parent: 'q' }, 'sharedDocs/pdf/comments/a2': { by: 'editor', name: 'Ed', text: 'Thanks', at: 3, parent: 'q' }, 'sharedDocs/pdf/comments/z': { by: 'owner', name: 'Owner', text: 'Another', at: 4 },
    'accounts/paused': { suspended: true }, 'sharedDocs/theirs': { kind: 'pdf', owner: 'paused', members: {}, memberIds: [] }, 'sharedDocs/theirs/comments/p': { by: 'paused', text: 'Mine', at: 1 },
  });
  const pdf = { kind: 'file', id: 'pdf' }, now = async (path) => Object.fromEntries((await full.collection(path).get()).docs.map((d) => [d.id, d.data()])), before = await now('sharedDocs/pdf/comments');
  for (const uid of ['viewer', 'stranger']) assert.equal((await ask(uid, { at: pdf, id: 'q' })).status, 'refused', uid);
  assert.equal((await ask('rev', { at: pdf, id: 'z' })).status, 'refused'); assert.equal((await ask('rev', { at: pdf, id: 'a1' })).status, 'refused');
  assert.equal((await ask('paused', { at: { kind: 'file', id: 'theirs' }, id: 'p' })).status, 'refused', 'a paused account only reads');
  for (const uid of ['rev', 'owner', 'editor']) {
    out = await ask(uid, { at: pdf, id: 'q' }); assert.equal(out.status, 'ok'); assert.deepEqual(Object.keys(await now('sharedDocs/pdf/comments')), ['z'], 'its answers go with it');
    assert.equal((await ask(uid === 'rev' ? 'owner' : 'rev', { restore: out.kept })).status, 'gone');
    assert.equal((await ask(uid, { restore: out.kept })).status, 'ok'); assert.deepEqual(await now('sharedDocs/pdf/comments'), before);
  }
  // The file itself has gone, or isn't shared with them now.
  out = await ask('rev', { at: pdf, id: 'q' }); await full.doc('sharedDocs/pdf').update({ 'members.rev.role': 'view' });
  assert.equal((await ask('rev', { restore: out.kept })).status, 'refused');

  // A training video's moments, and a teacher's marks on a task, in a class.
  await seed({
    'classes/course': { teacherId: 'owner', coTeachers: { co: { role: 'co' }, looks: { role: 'viewer' } }, status: 'active' }, 'classes/course/members/ana': { learnerId: 'l1' }, 'classes/course/members/ben': { learnerId: 'l2' },
    'classes/course/ttnotes/vid/c/m': { by: 'ana', name: 'Ana', t: 12, text: 'Good question', at: 1 }, 'classes/course/ttnotes/vid/c/n': { by: 'ben', name: 'Ben', t: 12, text: 'Yes', at: 2, parent: 'm' },
    'classes/course/annotations/h': { taskId: 't', target: 'task', kind: 'comment', visibility: 'class', start: 0, end: 4, replies: [{ by: 'owner', name: 'T', text: 'Look here', at: 1, teacher: true }, { by: 'ana', name: 'Ana', text: 'I see', at: 2 }], at: Timestamp.fromMillis(1000) },
  });
  const video = { kind: 'video', classId: 'course', key: 'vid' }, marks = { kind: 'class', classId: 'course' };
  const moments = await now('classes/course/ttnotes/vid/c'), notes = await now('classes/course/annotations');
  assert.equal((await ask('ben', { at: video, id: 'm' })).status, 'refused'); assert.equal((await ask('looks', { at: video, id: 'm' })).status, 'refused');
  for (const uid of ['ana', 'owner', 'co']) { out = await ask(uid, { at: video, id: 'm' }); assert.equal(out.status, 'ok'); assert.deepEqual(await now('classes/course/ttnotes/vid/c'), {}); assert.equal((await ask(uid, { restore: out.kept })).status, 'ok'); assert.deepEqual(await now('classes/course/ttnotes/vid/c'), moments); }
  for (const uid of ['ana', 'looks', 'stranger']) assert.equal((await ask(uid, { at: marks, id: 'h' })).status, 'refused', uid);
  out = await ask('co', { at: marks, id: 'h' }); assert.equal(out.status, 'ok'); assert.deepEqual(await now('classes/course/annotations'), {});
  assert.equal((await ask('co', { restore: out.kept })).status, 'ok'); assert.deepEqual(await now('classes/course/annotations'), notes);
  console.log('PASS deleting a comment and bringing it back');
} finally {
  await Promise.all([env.cleanup(), fire.cleanup(), deleteApp(admin)]);
}
