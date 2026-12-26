// Who may read and change a guide teachers mark with: its own teacher, or a school's teachers and admins. Never a learner.
// Run: npx firebase-tools@14 emulators:exec --only firestore --project demo-guides "node test/guides-rules.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-guides', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  for (const id of ['ana', 'ben', 'head']) await setDoc(doc(db, 'users', id), { role: 'teacher', displayName: id, email: `${id}@test.example` });
  await setDoc(doc(db, 'users', 'mia'), { role: 'learner', displayName: 'Mia', classId: 'c1' });
  await setDoc(doc(db, 'orgs', 'school'), { name: 'School', adminEmails: ['head@test.example'], teachers: { ana: { name: 'Ana', email: 'ana@test.example' } } });
});
const as = (id) => env.authenticatedContext(id, { email: `${id}@test.example`, email_verified: true }).firestore();
const ana = as('ana'), ben = as('ben'), head = as('head'), mia = env.authenticatedContext('mia').firestore();
const guide = (p = {}) => ({ owner: 'ana', org: null, kind: 'write', name: 'Ours', scale: 'points', criteria: [{ name: 'Ideas', max: 5, looks: 'Reasons', marks: [] }], ...p });
let n = 0;
const ok = async (p, what) => { await assertSucceeds(p).catch((e) => { throw Error(what + ': ' + e.message); }); n += 1; };
const no = async (p, what) => { await assertFails(p).catch(() => { throw Error(what); }); n += 1; };

await ok(setDoc(doc(ana, 'guides', 'own'), guide()), 'A teacher makes a guide');
await ok(getDoc(doc(ana, 'guides', 'own')), 'and reads it');
await ok(setDoc(doc(ana, 'guides', 'own'), guide({ name: 'Ours again' })), 'and changes it');
await ok(getDocs(query(collection(ana, 'guides'), where('owner', '==', 'ana'))), 'and lists their own');
await no(getDoc(doc(ben, 'guides', 'own')), 'Another teacher read it');
await no(setDoc(doc(ben, 'guides', 'own'), guide({ name: 'Mine now' })), 'Another teacher changed it');
await no(getDoc(doc(mia, 'guides', 'own')), 'A learner read it');
await no(setDoc(doc(mia, 'guides', 'm'), guide({ owner: 'mia' })), 'A learner made one');
await no(setDoc(doc(ana, 'guides', 'x'), guide({ owner: 'ben' })), 'A guide in another name');
await no(setDoc(doc(ana, 'guides', 'x'), guide({ criteria: [] })), 'A guide with no criteria');
await no(setDoc(doc(ana, 'guides', 'x'), guide({ extra: true })), 'A guide with something else on it');

const school = (p = {}) => guide({ owner: null, org: 'school', ...p });
await no(setDoc(doc(ana, 'guides', 'school'), school()), 'A teacher made the school’s guide');
await ok(setDoc(doc(head, 'guides', 'school'), school()), 'An admin makes the school’s guide');
await ok(getDoc(doc(ana, 'guides', 'school')), 'its teachers read it');
await ok(getDocs(query(collection(ana, 'guides'), where('org', '==', 'school'))), 'and list it');
await no(getDoc(doc(ben, 'guides', 'school')), 'A teacher outside the school read it');
await no(getDocs(query(collection(ben, 'guides'), where('org', '==', 'school'))), 'A teacher outside the school listed it');
await no(setDoc(doc(ana, 'guides', 'school'), school({ name: 'Changed' })), 'A teacher changed the school’s guide');
await no(setDoc(doc(ana, 'guides', 'own'), school()), 'A teacher gave their guide to the school');
await no(deleteDoc(doc(ana, 'guides', 'school')), 'A teacher deleted the school’s guide');
await ok(deleteDoc(doc(head, 'guides', 'school')), 'An admin deletes it');
await ok(deleteDoc(doc(ana, 'guides', 'own')), 'A teacher deletes their own');
await env.cleanup();
console.log(`Guides: ${n} checks passed`);
