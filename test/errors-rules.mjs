// Errors: our server writes them, super admins read them, no browser changes them, and nobody reads who had one. The keeping itself runs here too.
// Run: npx firebase-tools@14 emulators:exec --only firestore --project demo-guides "node test/errors-rules.mjs"
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { faultOf } from '../functions/errors/clean.js';
import { changeFault, idOf, keepFault, keepJobFault, mailFaults, NEW_A_DAY } from '../functions/errors/keep.js';

const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
initializeApp({ projectId: 'demo-guides' });
const server = getFirestore();
const f = (x = {}) => faultOf({ kind: 'code', name: 'TypeError', words: 'x is not a function', lines: ['A.js:1:2'], place: 'class', who: 'teacher', browser: 'Chrome 142 on Windows', build: 1000, ...x });
const id = idOf(f());
await server.recursiveDelete(server.collection('appErrors')); await server.recursiveDelete(server.collection('appErrorDays')); await server.doc('admin/errorMail').delete();

// Ten people at the same moment, one of them twice.
await Promise.all([...Array(10).keys(), 0].map((i) => keepFault(server, f(), `u${i}`)));
let r = (await server.doc(`appErrors/${id}`).get()).data();
assert.deepEqual([r.count, r.people, r.state], [11, 10, 'open']);
assert.ok(!JSON.stringify([r, (await server.collection('appErrorPeople').get()).docs.map((d) => [d.id, d.data()])]).includes('u1'), 'who had it isn’t written anywhere');
const mails = [];
assert.equal(await mailFaults(server, ['sam@test.example'], async (to, m) => void mails.push([to, m])), 1);
assert.match(mails[0][1].said[0], /^Something stopped working: Classes\nError: [\s\S]*\nHappened: 11 times, to 10 people\n/); assert.ok(!/\bu\d/.test(mails[0][1].said[0]), 'nobody is named in the email');
assert.equal(await changeFault(server, { id, state: 'fixed' }), true);
await keepFault(server, f(), 'u1'); assert.equal((await server.doc(`appErrors/${id}`).get()).get('state'), 'fixed');
await keepFault(server, f({ build: 1001 }), 'u1'); r = (await server.doc(`appErrors/${id}`).get()).data(); assert.deepEqual([r.state, r.back, r.people], ['open', true, 10]);
await keepJobFault('Email: invitations', Error('connect ECONNREFUSED'), server);
assert.equal((await server.collection('appErrors').where('kind', '==', 'job').get()).size, 1);
await server.doc(`appErrorDays/${new Date().toISOString().slice(0, 10)}`).set({ n: NEW_A_DAY });
assert.equal(await keepFault(server, f({ words: 'another one' }), 'u1'), false, 'a full day takes no new kinds');
assert.equal(await keepFault(server, f(), 'u1'), true, 'the ones we know are still counted');

const env = await initializeTestEnvironment({ projectId: 'demo-guides', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.withSecurityRulesDisabled(async (c) => {
  for (const u of ['ana', 'sam']) await setDoc(doc(c.firestore(), 'users', u), { role: 'teacher', displayName: u, email: `${u}@test.example` });
  await setDoc(doc(c.firestore(), 'superAdmins', 'sam@test.example'), { at: 1 });
});
const as = (u) => env.authenticatedContext(u, { email: `${u}@test.example`, email_verified: true }).firestore(), sam = as('sam');
await assertSucceeds(getDocs(query(collection(sam, 'appErrors'), orderBy('last', 'desc'), limit(300))));
await assertSucceeds(getDocs(query(collection(sam, 'appErrors'), where('state', '==', 'open'), limit(100))));
await assertFails(getDocs(query(collection(sam, 'appErrorPeople'), limit(5))));
for (const db of [as('ana'), env.unauthenticatedContext().firestore()]) await assertFails(getDoc(doc(db, 'appErrors', id)));
for (const db of [sam, as('ana'), env.unauthenticatedContext().firestore()]) {
  await assertFails(setDoc(doc(db, 'appErrors', 'new'), { count: 1 })); await assertFails(updateDoc(doc(db, 'appErrors', id), { state: 'fixed' })); await assertFails(deleteDoc(doc(db, 'appErrors', id)));
  await assertFails(setDoc(doc(db, 'appErrorPeople', 'x'), {})); await assertFails(setDoc(doc(db, 'appErrorDays', '2027-01-01'), { n: 0 }));
}
await env.cleanup();
console.log('Errors: kept once each, told once, read by super admins only.');
process.exit(0);
