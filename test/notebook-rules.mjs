// The class notebook's rules, against disposable Firestore and Realtime Database emulators:
// npx firebase emulators:exec --only firestore,database --project demo-notebook -c firebase.notebook.json "node test/notebook-rules.mjs"
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { get, ref, remove, set, update } from 'firebase/database';

const at = (v) => { const [host, port] = v.split(':'); return { host, port: Number(port) }; };
const projectId = 'demo-notebook';
const env = await initializeTestEnvironment({
  projectId,
  firestore: { ...at(process.env.FIRESTORE_EMULATOR_HOST), rules: await readFile('firestore.rules', 'utf8') },
  database: { ...at(process.env.FIREBASE_DATABASE_EMULATOR_HOST), rules: await readFile('database.rules.json', 'utf8') },
});
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore'), { getDatabase } = require('firebase-admin/database');
initializeApp({ projectId, databaseURL: `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}?ns=${projectId}` });
const admin = getFirestore(), realtime = getDatabase();
const { followLesson, followTopic, openNotebook, syncNotebookAccess } = await import('../functions/collab/notebook.js');

const who = (uid, learner) => { const c = env.authenticatedContext(uid, { email: learner ? `${uid}@learners.lesson-lit.firebaseapp.com` : `${uid}@example.test` }); return { fs: c.firestore(), rt: c.database() }; };
const teacher = who('teacher'), co = who('co'), viewer = who('viewer'), mia = who('mia', true), leo = who('leo', true), other = who('other', true), stranger = who('stranger');
const S = (u, id) => doc(u.fs, 'classes/c1/nbSections', id), P = (u, id) => doc(u.fs, 'classes/c1/nbPages', id), M = (u, id) => doc(u.fs, 'classes/c1/nbMedia', id);
const R = (u, path) => ref(u.rt, path);
const section = (by, more = {}) => ({ title: 'Past simple', itemId: 'i1', order: 0, hidden: false, shown: true, by, at: 1, deletedAt: null, ...more });
const page = (by, sid, more = {}) => ({ sid, title: 'Notes', order: 1, level: 0, hidden: false, locked: false, shown: true, by, byName: by, at: 1, deletedAt: null, ...more });
const change = (by) => ({ u: 'AAAA', by, c: 1, at: 1 });

try {
  await env.withSecurityRulesDisabled(async (c) => {
    const f = c.firestore();
    await setDoc(doc(f, 'classes/c1'), { name: 'B1', teacherId: 'teacher', status: 'active', coTeachers: { co: { role: 'co' }, viewer: { role: 'viewer' } } });
    await setDoc(doc(f, 'classes/c2'), { name: 'B2', teacherId: 'stranger', status: 'active' });
    for (const u of ['mia', 'leo']) await setDoc(doc(f, 'classes/c1/members', u), { learnerId: u });
    await setDoc(doc(f, 'classes/c2/members/other'), { learnerId: 'other' });
    await setDoc(doc(f, 'classes/c1/items/i1'), { title: 'Past simple', type: 'lesson', hidden: false });
    await setDoc(doc(f, 'classes/c1/items/i2'), { title: 'Surprise test', type: 'lesson', hidden: true });
  });

  // ---- who is in the class, copied by the server
  await assertFails(set(R(mia, 'notebookAccess/c1/who/mia'), 'teacher'));
  assert.deepEqual(await openNotebook(admin, realtime, { uid: 'mia' }, { classId: 'c1' }), { role: 'learner' });
  await assert.rejects(openNotebook(admin, realtime, { uid: 'other' }, { classId: 'c1' }), /not in this class/);
  await assert.rejects(openNotebook(admin, realtime, null, { classId: 'c1' }), /Sign in/);
  assert.deepEqual((await realtime.ref('notebookAccess/c1/who').get()).val(), { teacher: 'teacher', co: 'teacher', viewer: 'viewer', mia: 'learner', leo: 'learner' });
  await syncNotebookAccess(admin, realtime, 'c2');
  await assertSucceeds(get(R(mia, 'notebookAccess/c1/who/mia')));
  await assertFails(get(R(mia, 'notebookAccess/c1/who/leo')));
  await assertFails(get(R(stranger, 'notebookAccess/c1/archived')));

  // ---- a learner opens a lesson's section first
  await assertSucceeds(set(R(mia, 'notebookFlags/c1/s/l-i1'), { by: 'mia' }));
  await assertSucceeds(setDoc(S(mia, 'l-i1'), section('mia')));
  await assertFails(setDoc(S(leo, 'l-i1'), section('leo'))); // it's there already
  await assertFails(setDoc(S(mia, 'l-i2'), section('mia', { itemId: 'i2' }))); // a lesson they can't see
  await assertFails(setDoc(S(mia, 'own'), section('mia', { itemId: null }))); // only teachers add sections
  await assertFails(setDoc(S(mia, 'l-i9'), section('mia', { itemId: 'i1' })));
  await assertFails(updateDoc(S(mia, 'l-i1'), { title: 'Mine' }));
  await assertFails(set(R(mia, 'notebookFlags/c1/s/own'), { by: 'mia' }));
  await assertSucceeds(updateDoc(S(co, 'l-i1'), { colour: 3 }));
  await assertFails(updateDoc(S(viewer, 'l-i1'), { colour: 2 }));
  await assertFails(getDoc(S(other, 'l-i1')));
  await assertFails(getDoc(S(stranger, 'l-i1')));

  // ---- pages
  await assertSucceeds(set(R(mia, 'notebookFlags/c1/p/p1'), { s: 'l-i1', by: 'mia' }));
  await assertSucceeds(setDoc(P(mia, 'p1'), page('mia', 'l-i1')));
  await assertFails(setDoc(P(mia, 'p2'), page('leo', 'l-i1')));
  await assertFails(setDoc(P(mia, 'p2'), page('mia', 'l-i1', { order: 'first' })));
  await assertFails(set(R(leo, 'notebookFlags/c1/p/p1'), { s: 'l-i1', by: 'leo' }));
  await assertSucceeds(updateDoc(P(mia, 'p1'), { title: 'Mia’s notes' }));
  await assertFails(updateDoc(P(leo, 'p1'), { title: 'Leo was here' }));
  await assertFails(updateDoc(P(mia, 'p1'), { order: 0 }));
  await assertFails(updateDoc(P(leo, 'p1'), { deletedAt: Date.now(), deletedBy: 'leo', shown: false }));
  await assertFails(deleteDoc(P(mia, 'p1')));
  await assertSucceeds(getDocs(query(collection(mia.fs, 'classes/c1/nbPages'), where('shown', '==', true))));
  await assertFails(getDocs(collection(mia.fs, 'classes/c1/nbPages')));
  await assertSucceeds(getDocs(collection(viewer.fs, 'classes/c1/nbPages')));

  // ---- what is on a page
  const p1 = 'notebookPages/c1/p1';
  await assertSucceeds(set(R(mia, `${p1}/u/a`), change('mia')));
  await assertSucceeds(set(R(leo, `${p1}/u/b`), change('leo')));
  await assertSucceeds(set(R(co, `${p1}/u/c`), change('co')));
  await assertFails(set(R(leo, `${p1}/u/d`), change('mia'))); // under someone else's name
  await assertFails(set(R(leo, `${p1}/u/a`), change('leo'))); // what is written stays: no one's change is replaced
  await assertFails(remove(R(leo, `${p1}/u/a`)));
  await assertFails(set(R(leo, `${p1}/snap`), { s: 'AAAA' })); // only a teacher's screen folds the list
  await assertFails(remove(R(leo, p1)));
  await assertSucceeds(set(R(leo, `${p1}/aw/7`), { a: 'AAAA', at: 1 }));
  await assertSucceeds(get(R(viewer, p1)));
  await assertFails(set(R(viewer, `${p1}/u/e`), change('viewer')));
  for (const u of [other, stranger]) {
    await assertFails(get(R(u, p1)));
    await assertFails(set(R(u, `${p1}/u/x`), change('other')));
    await assertFails(set(R(u, `${p1}/aw/9`), { a: 'AAAA', at: 1 }));
    await assertFails(get(R(u, 'notebookFlags/c1')));
  }
  await assertSucceeds(set(R(teacher, `${p1}/snap`), { s: 'AAAA' }));
  await assertSucceeds(remove(R(teacher, `${p1}/u/a`)));

  // ---- the teacher's pointer
  const dot = { n: 1, w: 'Ada', p: '10,20,0;14,22,60' };
  await assertSucceeds(set(R(teacher, 'notebookPoint/c1/p1/teacher'), dot));
  await assertSucceeds(get(R(mia, 'notebookPoint/c1/p1')));
  await assertFails(set(R(mia, 'notebookPoint/c1/p1/mia'), dot));
  await assertFails(set(R(co, 'notebookPoint/c1/p1/teacher'), dot));
  await assertFails(set(R(teacher, 'notebookPoint/c1/p1/teacher'), { ...dot, p: 'x'.repeat(301) }));
  await assertFails(get(R(other, 'notebookPoint/c1/p1')));

  // ---- a page learners can only read
  await assertSucceeds(set(R(teacher, 'notebookFlags/c1/p/p1/l'), true));
  await assertFails(set(R(mia, 'notebookFlags/c1/p/p1/l'), null));
  await assertSucceeds(get(R(mia, p1)));
  await assertFails(set(R(mia, `${p1}/u/f`), change('mia')));
  await assertSucceeds(set(R(teacher, `${p1}/u/f`), change('teacher')));
  await assertSucceeds(set(R(teacher, 'notebookFlags/c1/p/p1/l'), null));
  await assertSucceeds(set(R(mia, `${p1}/u/g`), change('mia')));

  // ---- a hidden page, and a page in a hidden section: nothing of it reaches a learner
  await assertSucceeds(set(R(teacher, 'notebookFlags/c1/p/p3'), { s: 'l-i1', by: 'teacher', h: true }));
  await assertSucceeds(setDoc(P(teacher, 'p3'), page('teacher', 'l-i1', { title: 'Answers', hidden: true, shown: false })));
  await assertFails(getDoc(P(mia, 'p3')));
  await assertFails(get(R(mia, 'notebookPages/c1/p3')));
  await assertFails(set(R(mia, 'notebookPages/c1/p3/u/a'), change('mia')));
  await assertFails(set(R(mia, 'notebookFlags/c1/p/p3/h'), null));
  await assertSucceeds(set(R(teacher, 'notebookFlags/c1/s/l-i1/h'), true));
  await assertFails(get(R(mia, p1)));
  await assertFails(set(R(mia, 'notebookFlags/c1/p/p4'), { s: 'l-i1', by: 'mia' }));
  await assertSucceeds(set(R(teacher, 'notebookFlags/c1/s/l-i1/h'), null));

  // ---- a lesson's first page is the class's, also when a learner opened the notebook first
  await assertSucceeds(set(R(mia, 'notebookFlags/c1/p/l-i1-1'), { s: 'l-i1', by: 'mia' }));
  await assertSucceeds(setDoc(P(mia, 'l-i1-1'), page('mia', 'l-i1', { title: 'Class notes' })));
  await assertFails(set(R(mia, 'notebookFlags/c1/p/l-i1-1/d'), true));
  await assertFails(updateDoc(P(mia, 'l-i1-1'), { deletedAt: Date.now(), deletedBy: 'mia', shown: false }));
  await assertFails(updateDoc(P(mia, 'l-i1-1'), { title: 'Mine' }));
  await assertSucceeds(updateDoc(P(teacher, 'l-i1-1'), { deletedAt: Date.now(), deletedBy: 'teacher', deletedByName: 'Arda', shown: false }));
  await assertSucceeds(deleteDoc(P(teacher, 'l-i1-1'))); await assertSucceeds(set(R(teacher, 'notebookFlags/c1/p/l-i1-1'), null));

  // ---- a learner puts their own page in the bin, and takes it out again only with Undo
  await assertFails(set(R(leo, 'notebookFlags/c1/p/p1/d'), true));
  await assertSucceeds(set(R(mia, 'notebookFlags/c1/p/p1/d'), true));
  await assertFails(updateDoc(P(mia, 'p1'), { deletedAt: 5, deletedBy: 'mia', shown: false })); // an old date would skip the bin
  await assertSucceeds(updateDoc(P(mia, 'p1'), { deletedAt: Date.now(), deletedBy: 'mia', shown: false }));
  await assertFails(get(R(leo, p1)));
  await assertFails(set(R(mia, 'notebookFlags/c1/p/p1/d'), null));
  await assertFails(updateDoc(P(leo, 'p1'), { deletedAt: null, shown: true }));
  await assertSucceeds(updateDoc(P(teacher, 'p1'), { deletedAt: null, shown: true }));
  await assertSucceeds(set(R(teacher, 'notebookFlags/c1/p/p1/d'), null));
  await assertFails(update(R(mia, 'notebookFlags/c1/p/p1'), { d: true, w: 'leo' }));
  await assertSucceeds(update(R(mia, 'notebookFlags/c1/p/p1'), { d: true, w: 'mia' }));
  await assertSucceeds(updateDoc(P(mia, 'p1'), { deletedAt: Date.now(), deletedBy: 'mia', shown: false }));
  await assertFails(updateDoc(P(mia, 'p1'), { deletedAt: null, shown: true, locked: false, title: 'More' })); // as it was, and nothing else
  await assertFails(update(R(leo, 'notebookFlags/c1/p/p1'), { d: null, w: null }));
  await assertSucceeds(updateDoc(P(mia, 'p1'), { deletedAt: null, shown: true }));
  await assertSucceeds(update(R(mia, 'notebookFlags/c1/p/p1'), { d: null, w: null }));
  await assertSucceeds(get(R(leo, p1)));
  // Later, or when a teacher deleted it or asked for it to go for good, the bin is the teacher's.
  for (const gone of [{ deletedAt: Date.now() - 3600e3, deletedBy: 'mia' }, { deletedAt: Date.now(), deletedBy: 'teacher' }, { deletedAt: Date.now(), deletedBy: 'mia', purgeRequestedAt: Date.now() }]) {
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'classes/c1/nbPages/p1'), { ...gone, shown: false }));
    await assertFails(updateDoc(P(mia, 'p1'), { deletedAt: null, shown: true }));
  }
  await assertSucceeds(set(R(teacher, 'notebookFlags/c1/p/p1/d'), true)); await assertFails(update(R(mia, 'notebookFlags/c1/p/p1'), { d: null, w: null })); await assertSucceeds(set(R(teacher, 'notebookFlags/c1/p/p1/d'), null));
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'classes/c1/nbPages/p1'), page('mia', 'l-i1', { title: 'Mia’s notes' })));

  // ---- pictures
  const pic = (by, more = {}) => ({ by, page: 'p1', type: 'image/jpeg', size: 100, data: 'data:image/jpeg;base64,AAAA', at: 1, ...more });
  await assertSucceeds(setDoc(M(mia, 'm1'), pic('mia')));
  await assertFails(setDoc(M(mia, 'm2'), pic('leo')));
  await assertFails(setDoc(M(mia, 'm2'), pic('mia', { data: 'data:text/html;base64,AAAA' })));
  await assertFails(setDoc(M(mia, 'm1'), pic('mia')));
  await assertSucceeds(getDoc(M(leo, 'm1')));
  await assertFails(setDoc(M(mia, 'm2'), pic('mia', { size: 1, data: 'data:image/jpeg;base64,' + 'A'.repeat(900) }))); // its size is what storage counts
  await assertFails(getDocs(collection(leo.fs, 'classes/c1/nbMedia')));
  await assertFails(getDoc(M(other, 'm1')));
  await assertFails(deleteDoc(M(leo, 'm1')));

  // ---- files: teachers add them, the class downloads them
  const F = (u, id) => doc(u.fs, 'classes/c1/nbFiles', id), part = (by, more = {}) => ({ by, page: 'p1', part: 0, size: 3, data: 'AAAA', at: 1, ...more });
  await assertSucceeds(setDoc(F(co, 'f_p0'), part('co'))); await assertFails(setDoc(F(mia, 'g_p0'), part('mia')));
  await assertFails(setDoc(F(teacher, 'g_p0'), part('teacher', { data: 'A'.repeat(900) }))); // its size is what storage counts
  await assertFails(setDoc(F(viewer, 'g_p0'), part('viewer')));
  await assertSucceeds(getDoc(F(leo, 'f_p0'))); await assertFails(getDocs(collection(leo.fs, 'classes/c1/nbFiles')));
  await assertFails(getDoc(F(other, 'f_p0'))); await assertFails(getDoc(F(stranger, 'f_p0'))); await assertFails(deleteDoc(F(mia, 'f_p0')));

  // ---- earlier versions: kept by anyone writing on the page, read and deleted by teachers
  const V = (u, id) => doc(u.fs, 'classes/c1/nbVersions', id), D = (u, id) => doc(u.fs, 'classes/c1/nbVersionData', id);
  const ver = (by, more = {}) => ({ page: 'p1', at: Date.now(), by, who: 'Mia', ...more }), dat = (by, more = {}) => ({ page: 'p1', at: Date.now(), by, s: 'AAAA', size: 3, ...more });
  await assertSucceeds(setDoc(V(mia, 'v1'), ver('mia'))); await assertSucceeds(setDoc(D(mia, 'v1'), dat('mia')));
  await assertFails(setDoc(V(leo, 'v1'), ver('leo'))); // kept once
  await assertFails(setDoc(V(mia, 'v2'), ver('leo')));
  await assertFails(setDoc(V(mia, 'v2'), ver('mia', { page: 'p3' }))); // a page they can't see
  await assertFails(setDoc(V(mia, 'v2'), ver('mia', { at: Date.now() + 4e9 }))); // it would outstay its 30 days
  await assertFails(setDoc(D(mia, 'v2'), dat('mia', { s: 'A'.repeat(900) }))); // its size is what storage counts
  await assertFails(setDoc(V(other, 'v2'), ver('other'))); await assertFails(setDoc(V(viewer, 'v2'), ver('viewer')));
  await assertFails(getDoc(D(mia, 'v1'))); await assertFails(getDocs(collection(mia.fs, 'classes/c1/nbVersions'))); await assertFails(deleteDoc(D(mia, 'v1')));
  await assertSucceeds(getDoc(D(viewer, 'v1'))); await assertFails(deleteDoc(D(viewer, 'v1')));
  await assertSucceeds(getDocs(query(collection(co.fs, 'classes/c1/nbVersions'), where('page', '==', 'p1'))));
  await assertFails(getDoc(D(other, 'v1'))); await assertFails(getDoc(D(stranger, 'v1')));
  await assertSucceeds(deleteDoc(D(co, 'v1'))); await assertSucceeds(deleteDoc(V(teacher, 'v1')));

  // ---- a lesson renamed or hidden: its section follows
  await admin.doc('classes/c1/items/i1').update({ title: 'Past simple 2', hidden: true });
  assert.deepEqual(await followLesson(admin, realtime, 'c1', 'i1'), { shown: false });
  assert.equal((await admin.doc('classes/c1/nbSections/l-i1').get()).get('title'), 'Past simple 2');
  await assertFails(getDoc(P(mia, 'p1')));
  await assertFails(get(R(mia, p1)));
  await admin.doc('classes/c1/items/i1').update({ hidden: false });
  await followLesson(admin, realtime, 'c1', 'i1');
  await assertSucceeds(getDoc(P(mia, 'p1')));
  await assertFails(getDoc(P(mia, 'p3'))); // hidden for itself, so still hidden
  // Its topic hidden: the same, for every lesson in it.
  await admin.doc('classes/c1/topics/unit9').set({ name: 'Unit nine', hidden: true, order: 0 }); await admin.doc('classes/c1/items/i1').update({ topicId: 'unit9' });
  await followTopic(admin, realtime, 'c1', 'unit9');
  await assertFails(getDoc(P(mia, 'p1'))); await assertFails(get(R(mia, p1)));
  await admin.doc('classes/c1/topics/unit9').update({ hidden: false }); await followTopic(admin, realtime, 'c1', 'unit9');
  await assertSucceeds(getDoc(P(mia, 'p1'))); await assertSucceeds(get(R(mia, p1)));
  await admin.doc('classes/c1/items/i1').delete();
  assert.deepEqual(await followLesson(admin, realtime, 'c1', 'i1'), { kept: true });
  await assertSucceeds(get(R(mia, p1)));

  // ---- someone who leaves the class, and an archived class
  await admin.doc('classes/c1/members/leo').delete();
  await syncNotebookAccess(admin, realtime, 'c1');
  await assertFails(get(R(leo, p1)));
  await syncNotebookAccess(admin, realtime, 'c1', 5); // an older copy arriving late
  await assertFails(get(R(leo, p1)));
  await admin.doc('classes/c1').update({ status: 'archived' });
  await syncNotebookAccess(admin, realtime, 'c1');
  await assertSucceeds(get(R(mia, p1)));
  for (const u of [teacher, mia]) await assertFails(set(R(u, `${p1}/u/z`), change(u === mia ? 'mia' : 'teacher')));
  await assertFails(setDoc(P(teacher, 'p9'), page('teacher', 'l-i1')));
  await assertFails(updateDoc(P(teacher, 'p1'), { title: 'Late' }));
  await assertFails(setDoc(M(mia, 'm3'), pic('mia')));

  // ---- the bin: kept for 30 days, then gone with its pictures and what was written, and nothing else touched
  const { purgeFileBin, BIN_RETENTION_MS } = await import('../scripts/file-bin-cleanup.mjs'), { notebookBytes } = await import('../scripts/communicative-space.mjs');
  const now = Date.now(), old = now - BIN_RETENTION_MS - 1, c3 = admin.doc('classes/c3');
  await c3.set({ name: 'B3', teacherId: 'teacher', status: 'active' });
  const put = async (id, sid, more) => { await c3.collection('nbPages').doc(id).set(page('teacher', sid, more)); await c3.collection('nbMedia').doc(`${id}-pic`).set({ by: 'teacher', page: id, type: 'image/jpeg', size: 1000, data: 'x', at: 1 }); await realtime.ref(`notebookPages/c3/${id}/u/a`).set(change('teacher')); await realtime.ref(`notebookFlags/c3/p/${id}`).set({ s: sid, by: 'teacher' }); };
  for (const [id, more] of Object.entries({ kept: { deletedAt: null }, binned: { deletedAt: now - 1000 }, old: { deletedAt: old }, asked: { deletedAt: now - 1000, purgeRequestedAt: now } })) await put(id, 's1', more);
  await put('gone1', 's2', { deletedAt: old });
  const kept = (id, page, at) => Promise.all([c3.collection('nbVersions').doc(id).set({ page, at, by: 'teacher', who: 'Ada' }), c3.collection('nbVersionData').doc(id).set({ page, at, by: 'teacher', s: 'AAAA', size: 7 })]);
  await kept('new', 'kept', now - 1000); await kept('past', 'kept', old); await kept('itspage', 'old', now - 1000);
  await c3.collection('nbSections').doc('s1').set(section('teacher', { deletedAt: old })); // it still has pages, so it waits for them
  await c3.collection('nbSections').doc('s2').set(section('teacher', { deletedAt: old }));
  await realtime.ref('notebookFlags/c3/s/s2').set({ by: 'teacher', h: true });
  for (const p of ['kept', 'old']) await c3.collection('nbFiles').doc(`${p}_p0`).set(part('teacher', { page: p }));
  assert.equal(await notebookBytes(c3), 5027);
  assert.equal(await purgeFileBin(admin, realtime, now), 3);
  assert.deepEqual((await c3.collection('nbPages').get()).docs.map((d) => d.id), ['binned', 'kept']);
  assert.deepEqual((await c3.collection('nbMedia').get()).docs.map((d) => d.id), ['binned-pic', 'kept-pic']);
  assert.deepEqual((await c3.collection('nbSections').get()).docs.map((d) => d.id), ['s1']);
  assert.deepEqual(Object.keys((await realtime.ref('notebookPages/c3').get()).val()), ['binned', 'kept']);
  assert.deepEqual((await realtime.ref('notebookFlags/c3').get()).val(), { p: { binned: { by: 'teacher', s: 's1' }, kept: { by: 'teacher', s: 's1' } } });
  assert.equal(await notebookBytes(c3), 2010);
  for (const c of ['nbVersions', 'nbVersionData']) assert.deepEqual((await c3.collection(c).get()).docs.map((d) => d.id), ['new']);
  assert.equal(await purgeFileBin(admin, realtime, now), 0);
  console.log('Class notebook rules: passed');
} finally { await env.cleanup(); }
process.exit(0);
