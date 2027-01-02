// Run against a disposable Firestore emulator: what the Cantonese app keeps is for the owner's own account, and nobody else.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { OWNER } from '../../functions/messaging/owner.js';
import { SECOND } from '../../functions/cantonese/owner.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const env = await initializeTestEnvironment({ projectId: 'demo-cantonese', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const kinds = ['phrases', 'takes', 'study', 'events'], all = [...kinds, 'sounds', 'trials'];
try {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const u of ['owner', 'super', 'teacher', 'proxy']) await setDoc(doc(db, 'users', u), { role: 'teacher' });
    await setDoc(doc(db, 'users/learner'), { role: 'learner', classId: 'c1' });
    await setDoc(doc(db, 'superAdmins/super@example.com'), { at: 1 });
    await setDoc(doc(db, 'cantoneseUse/owner'), { day: 'x' });
    for (const u of ['owner', 'super', 'teacher', 'learner']) { await setDoc(doc(db, 'cantonese', u), { voice: 'x' }); for (const k of all) await setDoc(doc(db, 'cantonese', u, k, 'a'), { at: 1 }); }
  });
  const as = (uid, token = {}) => env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true, ...token }).firestore();
  const others = { super: as('super'), teacher: as('teacher'), learner: as('learner'), nobody: env.unauthenticatedContext().firestore(), opened: as('owner', { email: OWNER, proxyBy: 'super' }), unproved: as('owner', { email: OWNER, email_verified: false }), renamed: as('owner') };
  for (const [who, db] of Object.entries(others)) for (const home of ['owner', who === 'nobody' ? 'owner' : ['opened', 'unproved', 'renamed'].includes(who) ? 'owner' : who]) {
    await assertFails(getDoc(doc(db, 'cantonese', home))); await assertFails(setDoc(doc(db, 'cantonese', home), { voice: 'y' }));
    for (const k of all) { const at = doc(db, 'cantonese', home, k, 'a'); await assertFails(getDoc(at)); await assertFails(getDocs(collection(db, 'cantonese', home, k))); await assertFails(setDoc(at, { at: 2 })); await assertFails(deleteDoc(at)); await assertFails(setDoc(doc(db, 'cantonese', home, k, 'new'), { at: 2 })); }
  }
  const db = as('owner', { email: OWNER });
  await assertSucceeds(getDoc(doc(db, 'cantonese/owner'))); await assertSucceeds(setDoc(doc(db, 'cantonese/owner'), { learn: true }, { merge: true }));
  for (const k of kinds) { const at = doc(db, 'cantonese/owner', k, 'b'); await assertSucceeds(setDoc(at, { at: 1 })); await assertSucceeds(updateDoc(at, { at: 2 })); await assertSucceeds(getDocs(collection(db, 'cantonese/owner', k))); await assertSucceeds(deleteDoc(at)); }
  // The sounds are the server's, and so is what it counts. Nobody else's place opens for the owner either.
  await assertSucceeds(getDocs(collection(db, 'cantonese/owner/sounds'))); await assertFails(setDoc(doc(db, 'cantonese/owner/sounds/b'), { at: 1 })); await assertFails(updateDoc(doc(db, 'cantonese/owner/sounds/a'), { at: 2 })); await assertSucceeds(deleteDoc(doc(db, 'cantonese/owner/sounds/a')));
  await assertSucceeds(getDocs(collection(db, 'cantonese/owner/trials'))); await assertFails(setDoc(doc(db, 'cantonese/owner/trials/b'), { at: 1 })); await assertFails(getDoc(doc(db, 'cantoneseUse/owner'))); await assertFails(setDoc(doc(db, 'cantoneseUse/owner'), { day: 'y' })); await assertFails(getDoc(doc(db, 'cantonese/teacher'))); await assertFails(getDoc(doc(db, 'cantonese/owner/other/a')));
  // The owner's second account has a place of its own. Neither opens the other's, and nobody stands in for it.
  const two = as('second', { email: SECOND });
  await assertSucceeds(setDoc(doc(two, 'cantonese/second'), { learn: true })); for (const k of kinds) await assertSucceeds(setDoc(doc(two, 'cantonese/second', k, 'b'), { at: 1 }));
  await assertFails(getDoc(doc(two, 'cantonese/owner'))); await assertFails(getDocs(collection(two, 'cantonese/owner/phrases'))); await assertFails(getDoc(doc(db, 'cantonese/second')));
  for (const token of [{ email: SECOND, proxyBy: 'super' }, { email: SECOND, email_verified: false }]) await assertFails(getDoc(doc(as('second', token), 'cantonese/second')));
  await assertFails(setDoc(doc(two, 'superAdmins/new@example.com'), { at: 1 }));
  console.log('PASS the Cantonese app’s phrases, recordings and log are for the owner’s own two accounts only.');
} finally { await env.cleanup(); }
