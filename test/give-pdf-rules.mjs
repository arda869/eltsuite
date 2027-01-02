// A PDF given to a class, with this repository's rules and the server's own code. Run against a disposable Firestore
// emulator only: the answers never reach a learner, and the red pen only when the teacher gives the copy back.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import * as lib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { initializeApp, deleteApp } from 'firebase/app';
import { getFirestore, collection, connectFirestoreEmulator, doc, getDoc, getDocs, query, setDoc, terminate, updateDoc, where } from 'firebase/firestore';
import { assessTaskForLearner } from '../functions/learning/assessment.js';
import { givePdf } from '../functions/learning/give-pdf-core.js';
import { readPdfWith } from '../functions/learning/read-pdf.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp: initializeAdmin } = require('firebase-admin/app'), { getFirestore: adminFirestore } = require('firebase-admin/firestore');
const projectId = 'demo-give-pdf', clients = [], [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
initializeAdmin({ projectId });
const db = adminFirestore();
const as = (uid, learner) => { const app = initializeApp({ projectId }, uid), d = getFirestore(app); connectFirestoreEmulator(d, host, Number(port), { mockUserToken: { sub: uid, email: learner ? `${uid}@learners.lesson-lit.firebaseapp.com` : `${uid}@example.test` } }); clients.push({ app, d }); return d; };
const denied = async (name, run) => { await assert.rejects(run, (e) => e.code === 'permission-denied', name); console.log('DENIED', name); };
const readPdf = (chunks) => readPdfWith(lib, new Uint8Array(Buffer.concat(chunks.map((c) => Buffer.from(c, 'base64')))));
const sheet = async (word) => { const d = await PDFDocument.create(), font = await d.embedFont(StandardFonts.Helvetica); d.addPage([595, 842]).drawText(`She ${word} to school.`, { x: 60, y: 700, size: 12, font }); return Buffer.from(await d.save()).toString('base64'); };
const boxes = [{ type: 'pdfBox', attrs: { page: 0, x: 0.1, y: 0.14, w: 0.3, h: 0.04 }, content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'q1', answers: ['walks'] } }] }] }];
try {
  for (const [id, role] of [['teacher', 'teacher'], ['co', 'teacher'], ['viewer', 'teacher'], ['outsider', 'teacher']]) await db.doc(`users/${id}`).set({ role, displayName: id });
  for (const [id, learnerId] of [['mia', 'l1'], ['leo', 'l2']]) { await db.doc(`users/${id}`).set({ role: 'learner', learnerId, classId: 'c1', displayName: id }); await db.doc(`classes/c1/members/${id}`).set({ learnerId, displayName: id }); await db.doc(`classes/c1/learners/${learnerId}`).set({ displayName: id, authUid: id }); }
  await db.doc('classes/c1').set({ teacherId: 'teacher', coTeachers: { co: { role: 'co' }, viewer: { role: 'viewer' } }, classCode: 'CLS-234', status: 'active' });
  await db.doc('sharedDocs/f1').set({ kind: 'pdf', title: 'Story', owner: 'teacher', members: {} });
  const leave = (copy, data) => db.doc(`sharedDocs/f1/private/give-${copy}-0`).set({ data });
  const ask = (copy, more = {}) => ({ classId: 'c1', fileId: 'f1', copy, parts: 1, pages: [{ w: 595, h: 842 }], boxes, title: 'Story', say: 'Answer A.', due: null, ...more });
  const give = (uid, copy, more) => givePdf({ db, uid, token: {}, data: ask(copy, more), readPdf });
  const teacher = as('teacher'), mia = as('mia', true), leo = as('leo', true), viewer = as('viewer'), outsider = as('outsider');

  // A copy with the answer in it is refused, and nothing of it reaches the class.
  await leave('bad', await sheet('walks'));
  await assert.rejects(() => give('teacher', 'bad'), (e) => e.code === 'failed-precondition' && e.reason === 'answer');
  assert.equal((await db.collection('classes/c1/items').get()).size, 0); assert.equal((await db.collection('classes/c1/media').get()).size, 0);
  await leave('ok', await sheet('     '));
  for (const who of ['mia', 'viewer', 'outsider', 'co']) await assert.rejects(() => give(who, 'ok'), (e) => e.code === 'permission-denied', who);
  const [one, two] = [await give('teacher', 'ok'), await give('teacher', 'ok')];
  assert.deepEqual(one, two, 'pressing twice gives one copy');
  assert.equal((await db.collection('classes/c1/items').get()).size, 1);
  assert.ok(!(await db.doc('sharedDocs/f1/private/give-ok-0').get()).exists, 'the waiting copy is gone');

  const { itemId, taskId } = one, task = `classes/c1/items/${itemId}/tasks/${taskId}`;
  const seen = await getDoc(doc(mia, task));
  assert.ok(seen.exists()); assert.ok(!/walks/.test(JSON.stringify(seen.data())), 'no answer in what a learner reads');
  const media = await getDoc(doc(mia, 'classes/c1/media/pdf-ok_p0'));
  assert.ok(!/walks/.test(JSON.stringify(await readPdf([media.data().data]))), 'no answer in the learner’s file');
  assert.deepEqual((await db.doc(`${task}/private/key`).get()).data().q1.answers, ['walks']);
  await denied('a learner reads the answers before handing in', () => getDoc(doc(mia, `${task}/private/key`)));
  await denied('a learner reads the teacher’s own PDF', () => getDoc(doc(mia, 'sharedDocs/f1')));
  await denied('a learner reads where the PDF was given', () => getDocs(collection(mia, 'sharedDocs/f1/private')));

  await setDoc(doc(mia, `classes/c1/answers/${taskId}_mia`), { learnerUid: 'mia', learnerId: 'l1', itemId, taskId, responses: { q1: 'walks', _pen: { pen: '[]' } }, checked: false, updatedAt: new Date() });
  await denied('a learner reads a classmate’s copy', () => getDoc(doc(leo, `classes/c1/answers/${taskId}_mia`)));
  const got = await assessTaskForLearner(db, { uid: 'mia', token: {} }, { classId: 'c1', itemId, taskId, action: 'check' });
  assert.equal(got.key, null); assert.deepEqual(got.right, { q1: true });
  assert.ok(!/walks/.test(JSON.stringify(got)), 'handing in tells right or wrong, never the answer');
  assert.equal((await db.doc(`classes/c1/answers/${taskId}_mia`).get()).data().score, 1);
  // No checking: the class's teacher chooses it, and then nobody tells the learner what is right. The teacher keeps the score.
  const item = `classes/c1/items/${itemId}`, quiet = { givenPdf: { ...(await db.doc(item).get()).data().givenPdf, quiet: true } };
  await denied('a learner changes the checking', () => updateDoc(doc(mia, item), quiet)); await denied('a teacher who only views changes the checking', () => updateDoc(doc(viewer, item), quiet));
  await updateDoc(doc(teacher, item), quiet);
  assert.deepEqual(await assessTaskForLearner(db, { uid: 'mia', token: {} }, { classId: 'c1', itemId, taskId, action: 'check' }), { key: null, checked: true });
  assert.equal((await db.doc(`classes/c1/answers/${taskId}_mia`).get()).data().score, 1);
  await denied('a learner reads the answers after handing in', () => getDoc(doc(mia, `${task}/private/key`)));

  // In a lesson: the same check, then a task at the end of it, or a new lesson learners can't see yet.
  await db.doc('classes/c1/items/l1').set({ type: 'lesson', title: 'Unit 3', order: 5, hidden: false }); await db.doc('classes/c1/items/l1/tasks/t0').set({ kind: 'task', title: 'Warmer', order: 4 });
  await leave('bad2', await sheet('walks'));
  await assert.rejects(() => give('teacher', 'bad2', { lesson: 'l1' }), (e) => e.reason === 'answer');
  assert.equal((await db.collection('classes/c1/items/l1/tasks').get()).size, 1); assert.ok(!(await db.doc('classes/c1/media/pdf-bad2').get()).exists);
  await leave('les', await sheet('     ')); await leave('new', await sheet('     '));
  for (const lesson of [itemId, 'gone']) await assert.rejects(() => give('teacher', 'les', { lesson }), (e) => e.code === 'failed-precondition', lesson);
  const put = await give('teacher', 'les', { lesson: 'l1', say: '' }); assert.deepEqual(put, { itemId: 'l1', taskId: 'pdf-les' }); assert.deepEqual(await give('teacher', 'les', { lesson: 'l1' }), put);
  const placed = (await getDoc(doc(mia, 'classes/c1/items/l1/tasks/pdf-les'))).data(); assert.equal(placed.order, 5); assert.equal(placed.givenPdf, undefined); assert.ok(!/walks/.test(JSON.stringify(placed)), 'no answer in the lesson');
  await denied('a learner reads the answers of a PDF in a lesson', () => getDoc(doc(mia, 'classes/c1/items/l1/tasks/pdf-les/private/key')));
  assert.equal((await db.doc('classes/c1/items/l1').get()).data().title, 'Unit 3', 'the lesson itself is as it was');
  const fresh = await give('teacher', 'new', { lesson: '' }), made = (await db.doc(`classes/c1/items/${fresh.itemId}`).get()).data(); assert.deepEqual([made.type, made.hidden, made.givenPdf], ['lesson', true, undefined]);
  assert.equal((await db.collection('sharedDocs/f1/private').get()).docs.filter((x) => x.id.startsWith('given-')).length, 1, 'only the PDF given to the class is in the list of learners’ copies');

  // The red pen.
  const at = (d, kind, uid = 'mia') => doc(d, `classes/c1/${kind}/${taskId}_${uid}`), lines = { learnerUid: 'mia', learnerId: 'l1', itemId, taskId, lines: '[]', by: 'teacher' };
  await setDoc(at(teacher, 'penMarks'), { ...lines, updatedAt: new Date() });
  await denied('a learner reads marks that wait', () => getDoc(at(mia, 'penMarks')));
  assert.ok(!(await getDoc(at(mia, 'penGiven'))).exists());
  await setDoc(at(teacher, 'penGiven'), { ...lines, at: 1 });
  assert.ok((await getDoc(at(mia, 'penGiven'))).exists(), 'given back, the learner has them');
  await denied('a classmate reads them', () => getDoc(at(leo, 'penGiven')));
  await denied('a learner lists everybody’s marks', () => getDocs(query(collection(leo, 'classes/c1/penGiven'), where('taskId', '==', taskId))));
  await denied('a learner writes marks', () => setDoc(at(mia, 'penGiven'), { ...lines, at: 2 }));
  await denied('a teacher who only views writes marks', () => setDoc(at(viewer, 'penMarks'), { ...lines, updatedAt: new Date() }));
  await denied('a teacher of another class reads marks', () => getDoc(at(outsider, 'penMarks')));
  // A teacher's signature is theirs alone.
  await setDoc(doc(teacher, 'users/teacher/signature/mine'), { src: 'data:image/png;base64,AA', ar: 2, at: 1 });
  await denied('a learner keeps a signature', () => setDoc(doc(mia, 'users/mia/signature/mine'), { src: 'data:image/png;base64,AA', ar: 2, at: 1 }));
  await denied('a colleague reads a signature', () => getDoc(doc(outsider, 'users/teacher/signature/mine')));
  await denied('a learner reads a signature', () => getDoc(doc(mia, 'users/teacher/signature/mine')));
  console.log('PASS a PDF given to a class keeps its answers');
} finally { for (const { app, d } of clients) { await terminate(d); await deleteApp(app); } }
