// An empty file that was made and left is tidied away (src/lib/tidyFile.ts): who can set and clear its mark, for every
// kind of file, and that the recycle bin's 30-day clean-up takes it. Against disposable emulators:
// npx firebase-tools@14 emulators:exec --only firestore,database --config firebase.notebook.json --project demo-tidied-files "node test/tidied-files-rules.mjs"
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { BIN_RETENTION_MS, purgeFileBin } from '../scripts/file-bin-cleanup.mjs';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_DATABASE_EMULATOR_HOST) throw Error('Disposable Firestore and Realtime Database emulators are required.');
const projectId = 'demo-tidied-files';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = deps('firebase-admin/app');
const app = initializeApp({ projectId, databaseURL: `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}?ns=${projectId}` });
const admin = deps('firebase-admin/firestore').getFirestore(app), realtime = deps('firebase-admin/database').getDatabase(app);

// Every kind there is, read from the app, so a new one is checked too; those that are tidied are among them.
const kinds = [...readFileSync('src/lib/sharedDocs.ts', 'utf8').match(/KIND_LABEL[^{]*\{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map((m) => m[1]);
const tidiedKinds = [...readFileSync('src/lib/tidyFile.ts', 'utf8').match(/const KINDS[^=]*= \[([^\]]*)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
assert.ok(tidiedKinds.length >= 11 && tidiedKinds.every((k) => kinds.includes(k)), 'the kinds are found in the app');

const own = {
  lesson: { standaloneLesson: true, lessonStyle: 'exam', density: 'dense' }, doc: { textSize: 10.5 }, flash: { flash: { answers: 'whole' } },
  minigame: { mini: { game: 'bridge', title: '', items: [{ w: '', c: '' }], settings: {} } }, survey: { survey: { look: 'paper', art: 'boat', questions: [] } },
  ...Object.fromEntries(['write', 'talk', 'say', 'map', 'chart'].map((k) => [k, { tool: { title: '' } }])),
};
const made = (kind, id, more = {}) => ({ path: '', owner: 'ann', ownerName: 'Ann', title: 'Untitled', kind, docKey: `key-${id}`, members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...own[kind], ...more });
const shared = { folder: 'drive', members: { ed: { role: 'edit' }, vic: { role: 'view' }, lee: { role: 'edit' } }, memberIds: ['ed', 'vic', 'lee'] };
// What the app writes: tidyFile, and restoreSharedDoc when the file is opened again.
const tidy = (at = Date.now()) => ({ deletedAt: at, tidied: true });
const back = () => ({ deletedAt: deleteField(), tidied: deleteField(), updatedAt: serverTimestamp(), title: 'Untitled' });

try {
  await env.clearFirestore();
  for (const uid of ['ann', 'ed', 'vic', 'ben', 'boss']) await admin.doc(`users/${uid}`).set({ role: 'teacher' });
  await admin.doc('users/lee').set({ role: 'learner' });
  await admin.doc('orgs/school').set({ name: 'School', adminEmails: ['boss@example.test'] });
  await admin.doc('sharedFolders/drive').set({ owner: 'ann', org: 'school', name: 'Drive', members: {}, memberIds: [] });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.test` }).firestore();
  const file = (db, id) => doc(db, 'sharedDocs', id), ann = as('ann');
  // People who can edit or read the file, a learner, its organisation's admin, a teacher without it, and somebody signed out.
  const others = [...['ed', 'vic', 'lee', 'boss', 'ben'].map((uid) => [uid, as(uid)]), ['signed out', env.unauthenticatedContext().firestore()]];
  const refused = async (what, id, patch) => { for (const [who, db] of others) await assertFails(updateDoc(file(db, id), patch())).catch((e) => { throw Error(`${who} could ${what}`, { cause: e }); }); };

  for (const kind of kinds) try {
    const f = file(ann, kind);
    await assertSucceeds(setDoc(f, made(kind, kind, shared)));
    await refused('tidy it', kind, () => tidy());
    await refused('set the mark alone', kind, () => ({ tidied: true }));
    await assertSucceeds(updateDoc(f, tidy()));
    assert.equal((await getDoc(f)).get('tidied'), true);
    await refused('bring it back', kind, back);
    await refused('clear the mark alone', kind, () => ({ tidied: deleteField() }));
    await assertSucceeds(updateDoc(f, back()));
    const now = (await getDoc(f)).data();
    assert.ok(!('tidied' in now) && !('deletedAt' in now), 'nothing of the mark stays');
    await assertSucceeds(updateDoc(file(as('ed'), kind), { title: 'Named' })); // it can be edited again

    // A file from before the mark, and one the teacher deleted: edited, deleted and brought back without it.
    const old = file(ann, `old-${kind}`);
    await admin.doc(old.path).set({ owner: 'ann', title: 'Older', kind, docKey: `key-old-${kind}`, ...shared });
    await assertSucceeds(updateDoc(file(as('ed'), `old-${kind}`), { title: 'Older, edited' }));
    await assertSucceeds(updateDoc(old, { deletedAt: Date.now() }));
    await assertSucceeds(updateDoc(old, back()));
    assert.equal((await getDoc(old)).get('deletedAt'), undefined);
  } catch (e) { throw Error(`${kind}: ${e.message}`, { cause: e }); }

  // The clean-up itself. Each file is marked by its owner, through the rules, as the app does it.
  await env.clearFirestore();
  await admin.doc('users/ann').set({ role: 'teacher' });
  const now = Date.now(), due = now - BIN_RETENTION_MS, words = (id) => realtime.ref(`collab/key-${id}`);
  const inside = { lesson: 'tasks', flash: 'cards', pd: 'sources' };
  const put = async (kind, id, at) => {
    await assertSucceeds(setDoc(file(ann, id), made(kind, id)));
    if (inside[kind]) await admin.doc(`sharedDocs/${id}/${inside[kind]}/one`).set({ order: 0 });
    await words(id).set({ init: 1 });
    await assertSucceeds(updateDoc(file(ann, id), tidy(at)));
  };
  for (const kind of tidiedKinds) {
    await put(kind, `${kind}-due`, due);
    await put(kind, `${kind}-early`, due + 60_000);
    await put(kind, `${kind}-back`, due);
    await assertSucceeds(updateDoc(file(ann, `${kind}-back`), back()));
  }
  assert.equal(await purgeFileBin(admin, realtime, now), tidiedKinds.length);
  const left = (await admin.collection('sharedDocs').get()).docs.map((d) => d.id).sort();
  assert.deepEqual(left, tidiedKinds.flatMap((k) => [`${k}-back`, `${k}-early`]).sort(), 'only the files past 30 days go');
  for (const kind of tidiedKinds) {
    assert.equal((await words(`${kind}-due`).get()).exists(), false, `${kind}: its words go with it`);
    for (const id of [`${kind}-early`, `${kind}-back`]) assert.ok((await words(id).get()).exists(), `${id}: its words stay`);
    if (inside[kind]) for (const [id, n] of [[`${kind}-due`, 0], [`${kind}-back`, 1]]) assert.equal((await admin.collection(`sharedDocs/${id}/${inside[kind]}`).get()).size, n, `${id}: what is inside`);
  }
  // The rest go when their own 30 days are over, and a file brought back never does.
  assert.equal(await purgeFileBin(admin, realtime, now + 60_000), tidiedKinds.length);
  assert.equal(await purgeFileBin(admin, realtime, now + 10 * BIN_RETENTION_MS), 0);
  assert.equal((await admin.collection('sharedDocs').get()).size, tidiedKinds.length);
  console.log(`Tidied files: the mark for ${kinds.length} kinds and the clean-up for ${tidiedKinds.length} passed`);
} finally { await env.cleanup(); await deleteApp(app); }
process.exit(0);
