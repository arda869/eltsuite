// Run against a disposable Firestore emulator: what a teacher writes beside “Who was there?” is for the class's teachers,
// a learner reads only their own attendance, and neither can be written by anybody else.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const env = await initializeTestEnvironment({ projectId: 'demo-attendance', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const now = Date.now(), HOUR = 36e5;
const reg = { itemId: 'beach', key: 'beach', title: '', day: '2027-01-04', start: now - 2 * HOUR, end: now - HOUR, did: 'Mia read aloud', at: now };
const came = (uid) => ({ itemId: 'beach', learnerId: 'l-' + uid, uid, name: uid, day: '2027-01-04', firstAt: reg.start, lastAt: reg.end, minutes: 0, corrected: 60, note: 'added by the teacher' });
try {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const u of ['owner', 'co', 'viewer', 'cover', 'late', 'other', 'admin']) await setDoc(doc(db, 'users', u), { role: 'teacher' });
    for (const u of ['mia', 'leo', 'out']) { await setDoc(doc(db, 'users', u), { role: 'learner', classId: u === 'out' ? 'c2' : 'c1' }); await setDoc(doc(db, 'accounts', u), { suspended: false }); }
    await setDoc(doc(db, 'orgs/o'), { admins: { admin: true }, teachers: { admin: true, owner: true } });
    await setDoc(doc(db, 'classes/c1'), { teacherId: 'owner', org: 'o', coTeachers: { co: { role: 'co' }, viewer: { role: 'viewer' } }, coverTeachers: { cover: { from: now - HOUR, until: now + HOUR }, late: { from: now - 3 * HOUR, until: now - HOUR } } });
    for (const u of ['mia', 'leo']) await setDoc(doc(db, 'classes/c1/members', u), { name: u, learnerId: 'l-' + u });
  });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore(), at = (uid, id = 's_0') => doc(as(uid), 'classes/c1/registers', id);
  // All of it in one write, as the page does it.
  const save = (uid, id = 's_0') => { const db = as(uid), b = writeBatch(db); b.set(doc(db, 'classes/c1/attendance/beach_mia'), came('mia')); b.set(doc(db, 'classes/c1/registers', id), reg); return b.commit(); };
  for (const u of ['mia', 'out', 'other', 'viewer', 'late', 'admin']) await assertFails(save(u));
  for (const u of ['owner', 'co', 'cover']) await assertSucceeds(save(u));
  // A learner never reads it: not by its name, not in a search, and not the one about their own lesson.
  for (const u of ['mia', 'leo', 'out', 'other', 'late', 'admin']) { await assertFails(getDoc(at(u))); await assertFails(getDocs(collection(as(u), 'classes/c1/registers'))); await assertFails(getDocs(query(collection(as(u), 'classes/c1/registers'), where('itemId', '==', 'beach')))); await assertFails(updateDoc(at(u), { did: 'x' })); await assertFails(deleteDoc(at(u))); }
  for (const u of ['owner', 'co', 'viewer', 'cover']) await assertSucceeds(getDocs(collection(as(u), 'classes/c1/registers')));
  await assertFails(updateDoc(at('viewer'), { did: 'x' })); await assertFails(deleteDoc(at('viewer')));
  // A learner's own attendance, as before, says nothing about what the class did, and nobody else's can be read.
  const mine = (await assertSucceeds(getDoc(doc(as('mia'), 'classes/c1/attendance/beach_mia')))).data(); if ('did' in mine) throw Error('the line is in what a learner reads');
  await assertFails(getDoc(doc(as('leo'), 'classes/c1/attendance/beach_mia'))); await assertFails(getDocs(collection(as('mia'), 'classes/c1/attendance')));
  await assertFails(setDoc(doc(as('leo'), 'classes/c1/attendance/beach_leo'), came('leo'))); // never that the teacher says so
  // Only what the page writes, and one line of it.
  await assertSucceeds(updateDoc(at('owner'), { did: 'x'.repeat(300) })); await assertFails(updateDoc(at('owner'), { did: 'x'.repeat(301) })); await assertFails(updateDoc(at('owner'), { away: ['leo'] })); await assertFails(setDoc(at('owner', 'new'), { ...reg, did: 5 }));
  await assertSucceeds(deleteDoc(at('co')));
  console.log('PASS who was there is written by the class’s teachers, and only they read what the class did.');
} finally { await env.cleanup(); }
