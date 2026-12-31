// Report a problem, against a disposable Firestore: only our server writes a report, only super admins read it, it holds
// nothing the window didn't show, and it goes with the teacher's account.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc } from 'firebase/firestore';
import { faultOf } from '../functions/errors/clean.js';
import { idOf, keepFault } from '../functions/errors/keep.js';
import { A_DAY, changeProblem, clearProblems, keepProblem } from '../functions/problems/keep.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const projectId = 'demo-problems', app = initializeApp({ projectId }, 'problems'), db = getFirestore(app);
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const refused = (p, words) => assert.rejects(p, (e) => words.test(e.message), String(words)), T = Date.UTC(2027, 0, 10, 12);
const auth = (uid, more = {}) => ({ uid, token: { email: `${uid}@school.example`, email_verified: true, ...more } });
const facts = { place: 'class', browser: 'Chrome 142 on Windows', screen: '1440 × 900', build: 1000, error: '' };
const all = async () => (await db.collection('problemReports').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
try {
  for (const u of ['ann', 'bea']) { await db.doc(`users/${u}`).set({ role: 'teacher', displayName: u === 'ann' ? 'Ann Lee' : 'Bea' }); await db.doc(`accounts/${u}`).set({ plan: 'free' }); }
  await db.doc('users/mia').set({ role: 'learner', learnerId: 'l-mia', classId: 'c' }); await db.doc('classes/c').set({ teacherId: 'ann' }); await db.doc('superAdmins/sam@school.example').set({ name: 'Sam' }); await db.doc('users/sam').set({ role: 'teacher', displayName: 'Sam' });
  // Kept as the window showed it, with nothing else that was sent.
  await keepProblem(db, auth('ann'), { ...facts, text: '  The page went white.\u0000\n Twice. ', path: '/class/abc', title: 'B1 Evening', name: 'Somebody else' }, T);
  const [r] = await all();
  assert.deepEqual(Object.keys(r).sort(), ['at', 'browser', 'build', 'email', 'error', 'expiresAt', 'id', 'name', 'place', 'screen', 'state', 'text', 'uid']);
  assert.deepEqual([r.text, r.name, r.email, r.place, r.screen, r.state, r.at], ['The page went white.\n Twice.', 'Ann Lee', 'ann@school.example', 'class', '1440 × 900', 'open', T]);
  assert.equal(r.expiresAt.toMillis(), T + 90 * 864e5);
  for (const d of [{ place: '/class/abc' }, { place: 'constructor' }]) { await keepProblem(db, auth('bea'), { ...facts, ...d, browser: 'Maria’s browser', screen: 'big', build: 'x', error: '../x', text: 'It stopped' }, T); }
  for (const x of (await all()).filter((x) => x.uid === 'bea')) assert.deepEqual([x.place, x.browser, x.screen, x.build, x.error], ['other', '', '', 0, '']);
  // After an error, each names the other, and the error keeps that when it happens again.
  const fault = faultOf({ kind: 'code', name: 'TypeError', words: 'x is not a function', lines: ['A.js:1:2'], place: 'class', who: 'teacher', browser: facts.browser, build: 1000 }), id = idOf(fault);
  await keepFault(db, fault, 'ann', T); await keepProblem(db, auth('ann'), { ...facts, error: id, text: 'It broke' }, T + 1); await keepFault(db, fault, 'bea', T + 2);
  const broke = (await all()).find((x) => x.text === 'It broke'), error = (await db.doc(`appErrors/${id}`).get()).data();
  assert.equal(broke.error, id); assert.deepEqual(error.problems, [broke.id]); assert.equal(error.count, 2);
  await keepProblem(db, auth('ann'), { ...facts, error: 'a'.repeat(32), text: 'No such error' }, T + 3); assert.equal((await all()).find((x) => x.text === 'No such error').error, '');
  // Teachers only, as themselves, with something to say, and so many a day.
  await refused(keepProblem(db, null, { ...facts, text: 'Hello' }), /Sign in/); await refused(keepProblem(db, auth('mia'), { ...facts, text: 'Hello' }), /Only teachers/); await refused(keepProblem(db, auth('ann', { proxyBy: 'sam' }), { ...facts, text: 'Hello' }), /your own account/);
  for (const text of ['', '  ', 5, undefined]) await refused(keepProblem(db, auth('ann'), { ...facts, text }, T), /Write what happened/);
  for (let n = 3; n < A_DAY; n++) await keepProblem(db, auth('ann'), { ...facts, text: 'Again' }, T);
  await refused(keepProblem(db, auth('ann'), { ...facts, text: 'Again' }, T), /You’ve sent 10 reports today/); await keepProblem(db, auth('ann'), { ...facts, text: 'Tomorrow' }, T + 864e5);
  // Who reads it, and who changes it.
  const as = (uid, more) => env.authenticatedContext(uid, { email: `${uid}@school.example`, email_verified: true, ...more }).firestore();
  await assertSucceeds(getDocs(query(collection(as('sam'), 'problemReports'), orderBy('at', 'desc'), limit(300))));
  for (const u of ['ann', 'bea', 'mia']) await assertFails(getDoc(doc(as(u), 'problemReports', r.id)));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'problemReports', r.id))); await assertFails(getDoc(doc(as('ann'), 'problemUse/ann')));
  for (const u of ['ann', 'sam']) { await assertFails(setDoc(doc(as(u), 'problemReports/new'), { text: 'x' })); await assertFails(updateDoc(doc(as(u), 'problemReports', r.id), { state: 'answered' })); await assertFails(deleteDoc(doc(as(u), 'problemReports', r.id))); }
  await refused(changeProblem(db, auth('ann'), { id: r.id, state: 'answered' }), /Only super admins/); await refused(changeProblem(db, auth('sam'), { id: r.id, state: 'gone' }), /Choose a report/);
  await changeProblem(db, auth('sam'), { id: r.id, state: 'answered' }); assert.equal((await db.doc(`problemReports/${r.id}`).get()).get('state'), 'answered');
  await clearProblems(db, 'ann'); assert.deepEqual([...new Set((await all()).map((x) => x.uid))], ['bea']); assert.equal((await db.doc('problemUse/ann').get()).exists, false);
  console.log('PASS a reported problem holds what the window showed, reaches super admins only, and goes with the account.');
} finally { await env.cleanup(); await deleteApp(app); }
