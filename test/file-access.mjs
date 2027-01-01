import { readFileSync, unlinkSync } from 'node:fs';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, serverTimestamp } from 'firebase/firestore';
const projectId = 'demo-ai-access';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const output = 'test/.file-names-built.mjs';
try {
  await env.withSecurityRulesDisabled(async c => {
    for (const uid of ['teacher', 'other']) await setDoc(doc(c.firestore(), 'users', uid), { role: 'teacher' });
    await setDoc(doc(c.firestore(), 'sharedFolders', 'library'), { owner: 'teacher', name: 'Library', members: { other: { role: 'edit' } }, memberIds: ['other'] });
  });
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'sharedDocs', 'style'), {
      kind: 'lesson', owner: 'teacher', title: 'Lesson', lessonStyle: 'teen', memberIds: ['other'], members: {other: {role:'edit'}},
    });
  });
  const teacher = env.authenticatedContext('teacher', { email: 'teacher@example.com' }).firestore();
  const other = env.authenticatedContext('other', { email: 'other@example.com' }).firestore();
  const sharedLesson = user => doc(user, 'sharedDocs', 'style');
  await assertSucceeds(updateDoc(sharedLesson(other), {title:'Renamed legacy lesson'}));
  for (const user of [teacher, other]) {
    for (const lessonStyle of ['adult','young','exam']) await assertSucceeds(updateDoc(sharedLesson(user), {lessonStyle}));
    await assertFails(updateDoc(sharedLesson(user), {lessonStyle:'poster'}));
  }
  globalThis.fileTestDb = teacher;
  globalThis.fileTestUid = 'teacher';
  await build({ entryPoints: ['src/lib/fileNames.ts'], outfile: output, bundle: true, format: 'esm', platform: 'node', external: ['firebase/firestore'], plugins: [{ name: 'test-session', setup(b) {
    b.onResolve({ filter: /^\.\/firebase$/ }, () => ({ path: 'test-session', namespace: 'test-session' }));
    b.onLoad({ filter: /.*/, namespace: 'test-session' }, () => ({ contents: 'export const db = globalThis.fileTestDb; export const auth = {currentUser: {uid: globalThis.fileTestUid}};', loader: 'js' }));
  } }] });
  const { placeNamedFiles, writeNamedFile } = await import('./.file-names-built.mjs');
  const scope = { owner: 'teacher' };
  const create = async (id) => writeNamedFile(doc(teacher, 'sharedDocs', id), scope, 'Same name', { owner: 'teacher', kind: 'doc', members: {}, memberIds: [] }, true, true);
  const names = await Promise.all(['one', 'two', 'three', 'four'].map(create));
  assert.equal(new Set(names).size, 4, 'simultaneous browser sessions must reserve distinct names');
  await assertFails(getDocs(collection(teacher, 'fileNamespaces')));
  const ref = doc(teacher, 'sharedDocs', 'one');
  assert.equal((await getDoc(ref)).exists(), true);
  await assertSucceeds(updateDoc(ref, { deletedAt: Date.now() }));
  await assertSucceeds(updateDoc(ref, { purgeRequestedAt: Date.now() }));
  await assertFails(updateDoc(ref, { deletedAt: 0 }));
  await assertFails(updateDoc(ref, { purgingAt: Date.now() }));
  await assertFails(updateDoc(doc(other, 'sharedDocs', 'one'), { deletedAt: 0 }));
  await assertFails(setDoc(doc(other, 'fileNamespaces', 'forged'), { owner: 'teacher', folder: '', path: '', version: 1 }));
  await assertSucceeds(setDoc(doc(other, 'fileNamespaces', 'library-lock'), { owner: 'teacher', folder: 'library', path: '', version: 1 }));
  // Sixty files, documents and media, go into a folder in one step; names the folder has get a number.
  const many = Array.from({ length: 60 }, (_, k) => ({ name: k % 2 ? `Sheet ${k}` : 'Same name', ref: k % 3 ? doc(teacher, 'sharedDocs', `many${k}`) : doc(teacher, 'users', 'teacher', 'archive', `many${k}`) }));
  await env.withSecurityRulesDisabled(async c => { for (const f of many) await setDoc(doc(c.firestore(), f.ref.path), f.ref.path.startsWith('users/')
    ? { name: f.name, kind: 'audio', type: 'audio/mpeg', size: 1, folder: '', updatedAt: 1 } : { owner: 'teacher', kind: 'doc', title: f.name, members: {}, memberIds: [] }); });
  await placeNamedFiles('teacher', 'Autumn term', many);
  const placed = await Promise.all(many.map(async f => { const d = (await getDoc(f.ref)).data(); return [d.path ?? d.folder, d.title ?? d.name]; }));
  assert.ok(placed.every(([folder]) => folder === 'Autumn term')); assert.equal(new Set(placed.map(([, n]) => n)).size, 60, 'every name is its own');
  assert.equal((await getDoc(many[1].ref)).data().title, 'Sheet 1');
  // A file from a teacher's device into an organisation's folder (src/lib/uploadToFolder.ts). It is the folder's owner's file from the
  // start, made whole, with no size until its parts are in. Then only its size changes. Nothing else about it is theirs to change.
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'users', 'looks'), { role: 'teacher' });
    await setDoc(doc(c.firestore(), 'sharedFolders', 'school'), { org: 'o1', owner: 'teacher', name: 'Worksheets', members: { other: { role: 'edit' }, looks: { role: 'view' } }, memberIds: ['other', 'looks'] });
  });
  const looks = env.authenticatedContext('looks', { email: 'looks@example.com' }).firestore(), up = (by, more = {}) => ({ owner: 'teacher', ownerName: 'Teacher', createdBy: by, folder: 'school', folderNoted: 'school', title: 'Worksheet', kind: 'file', docKey: 'fworksheet1', uploadStatus: 'ready', size: 0,
    file: { name: 'Worksheet.pdf', type: 'application/pdf', bytes: 4, parts: 1 }, members: { other: { role: 'edit' }, looks: { role: 'view' } }, memberIds: ['other', 'looks'], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...more });
  const sheet = (db) => doc(db, 'sharedDocs', 'worksheet'), part = (db) => doc(db, 'sharedDocs', 'worksheet', 'blob', 'p0');
  await assertFails(setDoc(sheet(looks), up('looks')), 'who may only look adds nothing');
  await assertSucceeds(setDoc(sheet(other), up('other')));
  await assertFails(setDoc(part(looks), { part: 0, data: 'AAAA' })); await assertSucceeds(setDoc(part(other), { part: 0, data: 'AAAA' }));
  await assertSucceeds(updateDoc(sheet(other), { size: 4, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(sheet(other), { file: { name: 'Other.exe', type: '', bytes: 1, parts: 1 } })); await assertFails(updateDoc(sheet(other), { uploadStatus: 'uploading' })); await assertFails(updateDoc(sheet(other), { owner: 'other' }));
  await assertFails(deleteDoc(sheet(other))); await assertFails(updateDoc(sheet(looks), { size: 9 })); await assertSucceeds(getDoc(part(looks)));
  console.log('File rules passed: an editor puts a file in an organisation’s folder, a viewer can’t. Many files moved in one step, concurrent names unique, private namespace protected, folder editor allowed, purge cannot be restored or forged.');
} finally {
  delete globalThis.fileTestDb; delete globalThis.fileTestUid;
  try { unlinkSync(output); } catch {}
  await env.cleanup();
}
